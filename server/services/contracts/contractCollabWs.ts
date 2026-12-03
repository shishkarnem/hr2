import type http from "http";
import { WebSocketServer, WebSocket } from "ws";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import {
  loadContractCollabState,
  saveContractCollabState,
  verifyEmployerCompanyWsAccess,
} from "./contractsDbService";

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;
const MSG_JSON = 2;

export interface CollabCanvasObject {
  id: string;
  type: "pen" | "rect" | "arrow" | "sticky" | "stamp";
  layerType: "annotation" | "print";
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  points?: number[];
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  text?: string;
  imageUrl?: string;
  authorId?: string;
  authorName?: string;
  updatedAt?: number;
}

interface ClientMeta {
  ws: WebSocket;
  employerId: string;
  displayName: string;
  role: string;
  awarenessClientIds: Set<number>;
}

interface CollabRoom {
  roomKey: string;
  companyId: string;
  templateId: string;
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  canvasObjects: Map<string, CollabCanvasObject>;
  clients: Map<WebSocket, ClientMeta>;
  persistTimer: ReturnType<typeof setTimeout> | null;
  loadedFromDb: boolean;
  lastUpdatedBy: string;
}

const rooms = new Map<string, CollabRoom>();

function sendBinary(ws: WebSocket, data: Uint8Array) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(data);
  }
}

function sendJson(ws: WebSocket, payload: Record<string, any>) {
  if (ws.readyState === WebSocket.OPEN) {
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_JSON);
    encoding.writeVarString(enc, JSON.stringify(payload));
    ws.send(encoding.toUint8Array(enc));
  }
}

function broadcastJson(room: CollabRoom, payload: Record<string, any>, excludeWs?: WebSocket) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, MSG_JSON);
  encoding.writeVarString(enc, JSON.stringify(payload));
  const msg = encoding.toUint8Array(enc);
  room.clients.forEach((_meta, clientWs) => {
    if (clientWs !== excludeWs && clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(msg);
    }
  });
}

function schedulePersist(room: CollabRoom) {
  if (room.persistTimer) clearTimeout(room.persistTimer);
  room.persistTimer = setTimeout(async () => {
    room.persistTimer = null;
    try {
      const update = Y.encodeStateAsUpdate(room.doc);
      const b64 = Buffer.from(update).toString("base64");
      const canvasArr = Array.from(room.canvasObjects.values());
      await saveContractCollabState({
        roomKey: room.roomKey,
        companyId: room.companyId,
        templateId: room.templateId,
        yjsUpdateB64: b64,
        canvasJson: JSON.stringify(canvasArr),
        updatedBy: room.lastUpdatedBy,
      });
    } catch (err) {
      console.error("[CollabWS] Failed persisting room state:", err);
    }
  }, 1200);
}

async function getOrCreateRoom(companyId: string, templateId: string): Promise<CollabRoom> {
  const roomKey = `contract:${companyId}:${templateId}`;
  const existing = rooms.get(roomKey);
  if (existing) return existing;

  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  const canvasObjects = new Map<string, CollabCanvasObject>();

  const room: CollabRoom = {
    roomKey,
    companyId,
    templateId,
    doc,
    awareness,
    canvasObjects,
    clients: new Map(),
    persistTimer: null,
    loadedFromDb: false,
    lastUpdatedBy: "",
  };

  doc.on("update", (update: Uint8Array, origin: any) => {
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_SYNC);
    syncProtocol.writeUpdate(enc, update);
    const bytes = encoding.toUint8Array(enc);
    room.clients.forEach((_meta, clientWs) => {
      if (clientWs !== origin) {
        sendBinary(clientWs, bytes);
      }
    });
    if (room.loadedFromDb) {
      schedulePersist(room);
    }
  });

  awareness.on(
    "update",
    ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: any) => {
      const changedClients = added.concat(updated).concat(removed);
      if (!changedClients.length) return;
      if (origin && room.clients.has(origin)) {
        const meta = room.clients.get(origin)!;
        added.forEach((id) => meta.awarenessClientIds.add(id));
        removed.forEach((id) => meta.awarenessClientIds.delete(id));
      }
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, MSG_AWARENESS);
      encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(awareness, changedClients));
      const bytes = encoding.toUint8Array(enc);
      room.clients.forEach((_meta, clientWs) => {
        if (clientWs !== origin) {
          sendBinary(clientWs, bytes);
        }
      });
    }
  );

  try {
    const saved = await loadContractCollabState(roomKey);
    if (saved) {
      if (saved.yjs_update_b64) {
        const buf = Buffer.from(saved.yjs_update_b64, "base64");
        if (buf.length > 0) {
          Y.applyUpdate(doc, new Uint8Array(buf), "db-load");
        }
      }
      if (saved.canvas_json) {
        const parsed = JSON.parse(saved.canvas_json);
        if (Array.isArray(parsed)) {
          for (const obj of parsed) {
            if (obj && obj.id) canvasObjects.set(String(obj.id), obj);
          }
        }
      }
    }
  } catch (err) {
    console.error("[CollabWS] Failed loading initial collab state:", err);
  }
  room.loadedFromDb = true;

  rooms.set(roomKey, room);
  return room;
}

export function getRoomOnlineUsers(companyId: string, templateId: string) {
  const roomKey = `contract:${companyId}:${templateId}`;
  const room = rooms.get(roomKey);
  if (!room) return [];
  const seen = new Map<string, { employerId: string; displayName: string; role: string }>();
  room.clients.forEach((meta) => {
    seen.set(meta.employerId, {
      employerId: meta.employerId,
      displayName: meta.displayName,
      role: meta.role,
    });
  });
  return Array.from(seen.values());
}

export function attachContractCollabWebSocketServer(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", async (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || "", "http://localhost");
      if (reqUrl.pathname !== "/ws/contracts") {
        return; // Ignore other upgrade paths
      }

      const companyId = String(reqUrl.searchParams.get("companyId") || "").trim();
      const templateId = String(reqUrl.searchParams.get("templateId") || "new").trim() || "new";
      const token = String(
        reqUrl.searchParams.get("token") ||
          req.headers["x-employer-token"] ||
          String(req.headers.authorization || "").replace(/^Bearer\s+/i, "")
      ).trim();

      if (!companyId || !token) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }

      const access = await verifyEmployerCompanyWsAccess(companyId, token);
      if (!access.authorized || !access.company) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req, {
          companyId: String(access.company.id),
          templateId,
          employerId: String(access.employer?.id || "admin"),
          displayName: access.displayName || "Участник команды",
          role: access.role || "member",
        });
      });
    } catch (err) {
      console.error("[CollabWS] Upgrade error:", err);
      try {
        socket.destroy();
      } catch {}
    }
  });

  wss.on(
    "connection",
    async (
      ws: WebSocket,
      _req: http.IncomingMessage,
      ctx: { companyId: string; templateId: string; employerId: string; displayName: string; role: string }
    ) => {
      const room = await getOrCreateRoom(ctx.companyId, ctx.templateId);
      const clientMeta: ClientMeta = {
        ws,
        employerId: ctx.employerId,
        displayName: ctx.displayName,
        role: ctx.role,
        awarenessClientIds: new Set(),
      };
      room.clients.set(ws, clientMeta);

      // 1. Send SyncStep1 from server Y.Doc
      const syncEnc = encoding.createEncoder();
      encoding.writeVarUint(syncEnc, MSG_SYNC);
      syncProtocol.writeSyncStep1(syncEnc, room.doc);
      sendBinary(ws, encoding.toUint8Array(syncEnc));

      // 2. Send current awareness states
      const awarenessStates = room.awareness.getStates();
      if (awarenessStates.size > 0) {
        const awEnc = encoding.createEncoder();
        encoding.writeVarUint(awEnc, MSG_AWARENESS);
        encoding.writeVarUint8Array(
          awEnc,
          awarenessProtocol.encodeAwarenessUpdate(room.awareness, Array.from(awarenessStates.keys()))
        );
        sendBinary(ws, encoding.toUint8Array(awEnc));
      }

      // 3. Send initial Canvas objects & room metadata
      const hasYjsContent = room.doc.getXmlFragment("default").length > 0;
      sendJson(ws, {
        type: "room:init",
        hasYjsContent,
        canvasObjects: Array.from(room.canvasObjects.values()),
        onlineUsers: getRoomOnlineUsers(ctx.companyId, ctx.templateId),
      });

      broadcastJson(room, {
        type: "presence:changed",
        onlineUsers: getRoomOnlineUsers(ctx.companyId, ctx.templateId),
      });

      ws.on("message", (raw: Buffer | ArrayBuffer | Buffer[]) => {
        try {
          const buf = Array.isArray(raw) ? Buffer.concat(raw) : Buffer.from(raw as ArrayBuffer);
          const decoder = decoding.createDecoder(new Uint8Array(buf));
          const msgType = decoding.readVarUint(decoder);

          if (msgType === MSG_SYNC) {
            const encoder = encoding.createEncoder();
            encoding.writeVarUint(encoder, MSG_SYNC);
            syncProtocol.readSyncMessage(decoder, encoder, room.doc, ws);
            room.lastUpdatedBy = ctx.displayName;
            if (encoding.length(encoder) > 1) {
              sendBinary(ws, encoding.toUint8Array(encoder));
            }
          } else if (msgType === MSG_AWARENESS) {
            const update = decoding.readVarUint8Array(decoder);
            awarenessProtocol.applyAwarenessUpdate(room.awareness, update, ws);
          } else if (msgType === MSG_JSON) {
            const str = decoding.readVarString(decoder);
            const payload = JSON.parse(str);
            if (!payload || typeof payload !== "object") return;

            if (payload.type === "canvas:upsert" && payload.object?.id) {
              const obj: CollabCanvasObject = {
                ...payload.object,
                id: String(payload.object.id).slice(0, 80),
                authorId: ctx.employerId,
                authorName: ctx.displayName,
                updatedAt: Date.now(),
              };
              room.canvasObjects.set(obj.id, obj);
              room.lastUpdatedBy = ctx.displayName;
              schedulePersist(room);
              broadcastJson(room, { type: "canvas:upsert", object: obj }, ws);
            } else if (payload.type === "canvas:delete" && payload.objectId) {
              const id = String(payload.objectId);
              room.canvasObjects.delete(id);
              room.lastUpdatedBy = ctx.displayName;
              schedulePersist(room);
              broadcastJson(room, { type: "canvas:delete", objectId: id }, ws);
            } else if (payload.type === "canvas:clear") {
              const scope = payload.scope === "all" ? "all" : "annotation";
              if (scope === "all") {
                room.canvasObjects.clear();
              } else {
                room.canvasObjects.forEach((v, k) => {
                  if (v.layerType !== "print") room.canvasObjects.delete(k);
                });
              }
              room.lastUpdatedBy = ctx.displayName;
              schedulePersist(room);
              broadcastJson(
                room,
                { type: "canvas:sync_all", canvasObjects: Array.from(room.canvasObjects.values()) },
                undefined
              );
            } else if (payload.type === "canvas:pointer") {
              broadcastJson(
                room,
                {
                  type: "canvas:pointer",
                  pointer: {
                    employerId: ctx.employerId,
                    name: ctx.displayName,
                    x: Number(payload.x || 0),
                    y: Number(payload.y || 0),
                    color: String(payload.color || "#E7C768"),
                    active: payload.active !== false,
                  },
                },
                ws
              );
            } else if (payload.type === "comments:changed") {
              broadcastJson(room, { type: "comments:changed" }, ws);
            } else if (payload.type === "version:saved") {
              broadcastJson(
                room,
                {
                  type: "version:saved",
                  version: payload.version,
                  authorName: ctx.displayName,
                },
                ws
              );
            }
          }
        } catch (err) {
          console.error("[CollabWS] Message handling error:", err);
        }
      });

      ws.on("close", () => {
        const meta = room.clients.get(ws);
        room.clients.delete(ws);
        if (meta && meta.awarenessClientIds.size > 0) {
          awarenessProtocol.removeAwarenessStates(
            room.awareness,
            Array.from(meta.awarenessClientIds),
            "disconnect"
          );
        }
        broadcastJson(room, {
          type: "presence:changed",
          onlineUsers: getRoomOnlineUsers(ctx.companyId, ctx.templateId),
        });
        // Flush state to DB when last teammate leaves and cleanup room later
        if (room.clients.size === 0) {
          if (room.persistTimer) clearTimeout(room.persistTimer);
          const update = Y.encodeStateAsUpdate(room.doc);
          const b64 = Buffer.from(update).toString("base64");
          const canvasArr = Array.from(room.canvasObjects.values());
          void saveContractCollabState({
            roomKey: room.roomKey,
            companyId: room.companyId,
            templateId: room.templateId,
            yjsUpdateB64: b64,
            canvasJson: JSON.stringify(canvasArr),
            updatedBy: room.lastUpdatedBy,
          }).catch(() => {});
          setTimeout(() => {
            const current = rooms.get(room.roomKey);
            if (current && current.clients.size === 0) {
              current.doc.destroy();
              rooms.delete(room.roomKey);
            }
          }, 30000);
        }
      });
    }
  );
}
