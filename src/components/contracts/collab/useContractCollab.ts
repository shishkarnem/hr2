import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { ContractCanvasObject } from "@/lib/contracts/contractMacros";

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;
const MSG_JSON = 2;

// Палитра без красного и зелёного (только золото, синий, фиолетовый, янтарный, циан, индиго, коралл/розовый)
const COLLAB_PALETTE = [
  "#E7C768",
  "#60A5FA",
  "#A78BFA",
  "#F59E0B",
  "#22D3EE",
  "#818CF8",
  "#FB923C",
  "#F472B6",
];

function pickColorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return COLLAB_PALETTE[Math.abs(hash) % COLLAB_PALETTE.length];
}

export interface RemoteCanvasPointer {
  employerId: string;
  name: string;
  x: number;
  y: number;
  color: string;
  active: boolean;
  ts: number;
}

export interface OnlineTeamUser {
  employerId: string;
  displayName: string;
  role: string;
  color?: string;
}

interface UseContractCollabParams {
  companyId: string;
  templateId?: string;
  employerId: string;
  employerName: string;
  onRemoteVersionSaved?: (version: number, authorName: string) => void;
  onRemoteCommentsChanged?: () => void;
}

export function useContractCollab({
  companyId,
  templateId,
  employerId,
  employerName,
  onRemoteVersionSaved,
  onRemoteCommentsChanged,
}: UseContractCollabParams) {
  const roomTemplateId = templateId && templateId.trim() ? templateId.trim() : "new";
  const userColor = useMemo(() => pickColorForId(employerId || employerName || "user"), [employerId, employerName]);

  const ydoc = useMemo(() => new Y.Doc(), [companyId, roomTemplateId]);
  const awareness = useMemo(() => new awarenessProtocol.Awareness(ydoc), [ydoc]);

  // Provider shim compatible with @tiptap/extension-collaboration-caret
  const collabProvider = useMemo(
    () => ({
      awareness,
      doc: ydoc,
    }),
    [awareness, ydoc]
  );

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const isUnmountedRef = useRef<boolean>(false);

  const [connected, setConnected] = useState(false);
  const [roomSeedNeeded, setRoomSeedNeeded] = useState(false);
  const [roomInitialized, setRoomInitialized] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlineTeamUser[]>([]);
  const [canvasObjects, setCanvasObjects] = useState<ContractCanvasObject[]>([]);
  const [remotePointers, setRemotePointers] = useState<Record<string, RemoteCanvasPointer>>({});

  const onRemoteVersionRef = useRef(onRemoteVersionSaved);
  onRemoteVersionRef.current = onRemoteVersionSaved;
  const onRemoteCommentsRef = useRef(onRemoteCommentsChanged);
  onRemoteCommentsRef.current = onRemoteCommentsChanged;

  const sendBinary = useCallback((bytes: Uint8Array) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(new Uint8Array(bytes));
    }
  }, []);

  const sendJson = useCallback((payload: Record<string, any>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, MSG_JSON);
    encoding.writeVarString(enc, JSON.stringify(payload));
    ws.send(new Uint8Array(encoding.toUint8Array(enc)));
  }, []);

  useEffect(() => {
    awareness.setLocalStateField("user", {
      employerId,
      name: employerName || "Коллега",
      color: userColor,
    });
  }, [awareness, employerId, employerName, userColor]);

  useEffect(() => {
    isUnmountedRef.current = false;
    setRoomInitialized(false);
    setRoomSeedNeeded(false);

    const onDocUpdate = (update: Uint8Array, origin: any) => {
      if (origin === "ws-remote") return;
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, MSG_SYNC);
      syncProtocol.writeUpdate(enc, update);
      sendBinary(encoding.toUint8Array(enc));
    };

    const onAwarenessUpdate = (
      { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
      origin: any
    ) => {
      if (origin === "ws-remote") return;
      const changed = added.concat(updated).concat(removed);
      if (!changed.length) return;
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, MSG_AWARENESS);
      encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(awareness, changed));
      sendBinary(encoding.toUint8Array(enc));
    };

    ydoc.on("update", onDocUpdate);
    awareness.on("update", onAwarenessUpdate);

    const connect = () => {
      if (isUnmountedRef.current) return;
      const token =
        (typeof window !== "undefined" &&
          (localStorage.getItem("emp_token") ||
            localStorage.getItem("employer_token") ||
            localStorage.getItem("admin_token"))) ||
        "";
      if (!companyId || !token) return;

      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}/ws/contracts?companyId=${encodeURIComponent(
        companyId
      )}&templateId=${encodeURIComponent(roomTemplateId)}&token=${encodeURIComponent(token)}`;

      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      ws.onopen = () => {
        if (isUnmountedRef.current) {
          ws.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setConnected(true);

        const syncEnc = encoding.createEncoder();
        encoding.writeVarUint(syncEnc, MSG_SYNC);
        syncProtocol.writeSyncStep1(syncEnc, ydoc);
        sendBinary(encoding.toUint8Array(syncEnc));

        const awEnc = encoding.createEncoder();
        encoding.writeVarUint(awEnc, MSG_AWARENESS);
        encoding.writeVarUint8Array(
          awEnc,
          awarenessProtocol.encodeAwarenessUpdate(awareness, [ydoc.clientID])
        );
        sendBinary(encoding.toUint8Array(awEnc));
      };

      ws.onmessage = (evt) => {
        if (typeof evt.data === "string") return;
        const decoder = decoding.createDecoder(new Uint8Array(evt.data as ArrayBuffer));
        const msgType = decoding.readVarUint(decoder);

        if (msgType === MSG_SYNC) {
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, MSG_SYNC);
          syncProtocol.readSyncMessage(decoder, encoder, ydoc, "ws-remote");
          if (encoding.length(encoder) > 1) {
            sendBinary(encoding.toUint8Array(encoder));
          }
        } else if (msgType === MSG_AWARENESS) {
          const update = decoding.readVarUint8Array(decoder);
          awarenessProtocol.applyAwarenessUpdate(awareness, update, "ws-remote");
        } else if (msgType === MSG_JSON) {
          const rawStr = decoding.readVarString(decoder);
          try {
            const payload = JSON.parse(rawStr);
            if (payload.type === "room:init") {
              setRoomInitialized(true);
              setRoomSeedNeeded(!payload.hasYjsContent);
              if (Array.isArray(payload.canvasObjects)) {
                setCanvasObjects(payload.canvasObjects);
              }
              if (Array.isArray(payload.onlineUsers)) {
                setOnlineUsers(
                  payload.onlineUsers.map((u: any) => ({
                    ...u,
                    color: pickColorForId(String(u.employerId || u.displayName || "")),
                  }))
                );
              }
            } else if (payload.type === "presence:changed" && Array.isArray(payload.onlineUsers)) {
              setOnlineUsers(
                payload.onlineUsers.map((u: any) => ({
                  ...u,
                  color: pickColorForId(String(u.employerId || u.displayName || "")),
                }))
              );
            } else if (payload.type === "canvas:upsert" && payload.object?.id) {
              setCanvasObjects((prev) => {
                const exists = prev.some((o) => o.id === payload.object.id);
                return exists
                  ? prev.map((o) => (o.id === payload.object.id ? payload.object : o))
                  : [...prev, payload.object];
              });
            } else if (payload.type === "canvas:delete" && payload.objectId) {
              setCanvasObjects((prev) => prev.filter((o) => o.id !== payload.objectId));
            } else if (payload.type === "canvas:sync_all" && Array.isArray(payload.canvasObjects)) {
              setCanvasObjects(payload.canvasObjects);
            } else if (payload.type === "canvas:pointer" && payload.pointer?.employerId) {
              const p = payload.pointer as RemoteCanvasPointer;
              setRemotePointers((prev) => {
                if (!p.active) {
                  const next = { ...prev };
                  delete next[p.employerId];
                  return next;
                }
                return { ...prev, [p.employerId]: { ...p, ts: Date.now() } };
              });
            } else if (payload.type === "comments:changed") {
              onRemoteCommentsRef.current?.();
            } else if (payload.type === "version:saved") {
              onRemoteVersionRef.current?.(Number(payload.version || 1), String(payload.authorName || "Коллега"));
            }
          } catch {
            // ignore bad JSON
          }
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (wsRef.current === ws) wsRef.current = null;
        if (!isUnmountedRef.current) {
          const delay = Math.min(8000, 1000 * Math.pow(1.6, reconnectAttemptRef.current));
          reconnectAttemptRef.current += 1;
          reconnectTimerRef.current = setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {}
      };
    };

    connect();

    // Clean up stale remote canvas pointers every 4s
    const pointerGc = setInterval(() => {
      const now = Date.now();
      setRemotePointers((prev) => {
        let changed = false;
        const next: Record<string, RemoteCanvasPointer> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (now - v.ts < 5000) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 3000);

    return () => {
      isUnmountedRef.current = true;
      clearInterval(pointerGc);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      ydoc.off("update", onDocUpdate);
      awareness.off("update", onAwarenessUpdate);
      try {
        wsRef.current?.close();
      } catch {}
      wsRef.current = null;
      ydoc.destroy();
    };
  }, [companyId, roomTemplateId, ydoc, awareness, sendBinary]);

  const upsertCanvasObject = useCallback(
    (obj: ContractCanvasObject) => {
      const enriched: ContractCanvasObject = {
        ...obj,
        authorId: employerId,
        authorName: employerName,
        updatedAt: Date.now(),
      };
      setCanvasObjects((prev) => {
        const exists = prev.some((o) => o.id === enriched.id);
        return exists ? prev.map((o) => (o.id === enriched.id ? enriched : o)) : [...prev, enriched];
      });
      sendJson({ type: "canvas:upsert", object: enriched });
    },
    [employerId, employerName, sendJson]
  );

  const deleteCanvasObject = useCallback(
    (objectId: string) => {
      setCanvasObjects((prev) => prev.filter((o) => o.id !== objectId));
      sendJson({ type: "canvas:delete", objectId });
    },
    [sendJson]
  );

  const clearCanvasLayer = useCallback(
    (scope: "annotation" | "all") => {
      if (scope === "all") {
        setCanvasObjects([]);
      } else {
        setCanvasObjects((prev) => prev.filter((o) => o.layerType === "print"));
      }
      sendJson({ type: "canvas:clear", scope });
    },
    [sendJson]
  );

  const broadcastCanvasPointer = useCallback(
    (x: number, y: number, active = true) => {
      sendJson({
        type: "canvas:pointer",
        x,
        y,
        color: userColor,
        active,
      });
    },
    [sendJson, userColor]
  );

  const notifyCommentsChanged = useCallback(() => {
    sendJson({ type: "comments:changed" });
  }, [sendJson]);

  const notifyVersionSaved = useCallback(
    (version: number) => {
      sendJson({ type: "version:saved", version });
    },
    [sendJson]
  );

  return {
    ydoc,
    awareness,
    collabProvider,
    userColor,
    connected,
    roomInitialized,
    roomSeedNeeded,
    markSeedDone: () => setRoomSeedNeeded(false),
    onlineUsers,
    canvasObjects,
    setCanvasObjects,
    remotePointers: Object.values(remotePointers),
    upsertCanvasObject,
    deleteCanvasObject,
    clearCanvasLayer,
    broadcastCanvasPointer,
    notifyCommentsChanged,
    notifyVersionSaved,
  };
}
