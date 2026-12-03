import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Konva from "konva";
import { ArrowUpRight, Eraser, MousePointer, PenTool, Square, StickyNote, Trash2, X } from "lucide-react";
import { ContractCanvasObject } from "@/lib/contracts/contractMacros";
import { RemoteCanvasPointer } from "./useContractCollab";

export type CanvasToolType = "select" | "pen" | "rect" | "arrow" | "sticky";

interface ContractKonvaCanvasProps {
  active: boolean;
  showAnnotations: boolean;
  widthPx: number;
  heightPx: number;
  tool: CanvasToolType;
  onChangeTool: (t: CanvasToolType) => void;
  strokeColor: string;
  onChangeStrokeColor: (c: string) => void;
  objects: ContractCanvasObject[];
  remotePointers: RemoteCanvasPointer[];
  onUpsertObject: (obj: ContractCanvasObject) => void;
  onDeleteObject: (id: string) => void;
  onClearAnnotations: () => void;
  onBroadcastPointer: (x: number, y: number, active: boolean) => void;
  toolbarHost?: HTMLElement | null;
}

// Цвета маркеров и пометок без красного и зелёного
const CANVAS_COLORS = ["#E7C768", "#2563EB", "#7C3AED", "#D97706", "#0891B2", "#1E293B"];

export default function ContractKonvaCanvas({
  active,
  showAnnotations,
  widthPx,
  heightPx,
  tool,
  onChangeTool,
  strokeColor,
  onChangeStrokeColor,
  objects,
  remotePointers,
  onUpsertObject,
  onDeleteObject,
  onClearAnnotations,
  onBroadcastPointer,
  toolbarHost,
}: ContractKonvaCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const layerRef = useRef<Konva.Layer | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stickyDraft, setStickyDraft] = useState<{ x: number; y: number; text: string } | null>(null);

  const activeRef = useRef(active);
  activeRef.current = active;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const colorRef = useRef(strokeColor);
  colorRef.current = strokeColor;
  const onUpsertRef = useRef(onUpsertObject);
  onUpsertRef.current = onUpsertObject;
  const onBroadcastRef = useRef(onBroadcastPointer);
  onBroadcastRef.current = onBroadcastPointer;

  const drawingRef = useRef<{
    id: string;
    type: "pen" | "rect" | "arrow";
    startX: number;
    startY: number;
    points: number[];
    node: Konva.Node;
  } | null>(null);
  const lastPointerSentRef = useRef<number>(0);

  // Initialize Konva Stage once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stage = new Konva.Stage({
      container: el,
      width: widthPx,
      height: heightPx,
    });
    const layer = new Konva.Layer();
    const tr = new Konva.Transformer({
      rotateEnabled: true,
      enabledAnchors: ["top-left", "top-right", "bottom-left", "bottom-right"],
      borderStroke: "#D99E41",
      anchorStroke: "#D99E41",
      anchorFill: "#F4EE8E",
      anchorSize: 9,
    });
    layer.add(tr);
    stage.add(layer);

    stageRef.current = stage;
    layerRef.current = layer;
    trRef.current = tr;

    stage.on("mousedown touchstart", (e) => {
      if (!activeRef.current) return;
      const pos = stage.getPointerPosition();
      if (!pos) return;

      const curTool = toolRef.current;
      if (curTool === "select") {
        if (e.target === stage) {
          setSelectedId(null);
          tr.nodes([]);
          layer.batchDraw();
        }
        return;
      }

      if (curTool === "sticky") {
        setStickyDraft({ x: Math.round(pos.x), y: Math.round(pos.y), text: "" });
        return;
      }

      const id = `cv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (curTool === "pen") {
        const line = new Konva.Line({
          id,
          points: [pos.x, pos.y],
          stroke: colorRef.current,
          strokeWidth: 3.5,
          tension: 0.4,
          lineCap: "round",
          lineJoin: "round",
          opacity: 0.85,
        });
        layer.add(line);
        drawingRef.current = {
          id,
          type: "pen",
          startX: pos.x,
          startY: pos.y,
          points: [pos.x, pos.y],
          node: line,
        };
      } else if (curTool === "rect") {
        const rect = new Konva.Rect({
          id,
          x: pos.x,
          y: pos.y,
          width: 1,
          height: 1,
          stroke: colorRef.current,
          strokeWidth: 2.5,
          fill: `${colorRef.current}22`,
          cornerRadius: 4,
        });
        layer.add(rect);
        drawingRef.current = {
          id,
          type: "rect",
          startX: pos.x,
          startY: pos.y,
          points: [],
          node: rect,
        };
      } else if (curTool === "arrow") {
        const arrow = new Konva.Arrow({
          id,
          points: [pos.x, pos.y, pos.x, pos.y],
          stroke: colorRef.current,
          fill: colorRef.current,
          strokeWidth: 3,
          pointerLength: 10,
          pointerWidth: 10,
        });
        layer.add(arrow);
        drawingRef.current = {
          id,
          type: "arrow",
          startX: pos.x,
          startY: pos.y,
          points: [pos.x, pos.y, pos.x, pos.y],
          node: arrow,
        };
      }
      layer.batchDraw();
    });

    stage.on("mousemove touchmove", () => {
      if (!activeRef.current) return;
      const pos = stage.getPointerPosition();
      if (!pos) return;

      const now = Date.now();
      if (now - lastPointerSentRef.current > 65) {
        lastPointerSentRef.current = now;
        onBroadcastRef.current(Math.round(pos.x), Math.round(pos.y), true);
      }

      const d = drawingRef.current;
      if (!d) return;

      if (d.type === "pen") {
        d.points = [...d.points, pos.x, pos.y];
        (d.node as Konva.Line).points(d.points);
      } else if (d.type === "rect") {
        const rx = Math.min(d.startX, pos.x);
        const ry = Math.min(d.startY, pos.y);
        const rw = Math.abs(pos.x - d.startX);
        const rh = Math.abs(pos.y - d.startY);
        (d.node as Konva.Rect).setAttrs({ x: rx, y: ry, width: rw, height: rh });
      } else if (d.type === "arrow") {
        d.points = [d.startX, d.startY, pos.x, pos.y];
        (d.node as Konva.Arrow).points(d.points);
      }
      layer.batchDraw();
    });

    const finishDraw = () => {
      const d = drawingRef.current;
      if (!d) return;
      drawingRef.current = null;

      if (d.type === "pen") {
        onUpsertRef.current({
          id: d.id,
          type: "pen",
          layerType: "annotation",
          x: 0,
          y: 0,
          points: d.points,
          stroke: colorRef.current,
          strokeWidth: 3.5,
        });
      } else if (d.type === "rect") {
        const attrs = (d.node as Konva.Rect).getAttrs();
        if ((attrs.width || 0) >= 6 && (attrs.height || 0) >= 6) {
          onUpsertRef.current({
            id: d.id,
            type: "rect",
            layerType: "annotation",
            x: Math.round(attrs.x || 0),
            y: Math.round(attrs.y || 0),
            width: Math.round(attrs.width || 10),
            height: Math.round(attrs.height || 10),
            stroke: colorRef.current,
            fill: `${colorRef.current}22`,
            strokeWidth: 2.5,
          });
        } else {
          d.node.destroy();
        }
      } else if (d.type === "arrow") {
        const pts = d.points;
        const dist = Math.hypot((pts[2] || 0) - (pts[0] || 0), (pts[3] || 0) - (pts[1] || 0));
        if (dist >= 10) {
          onUpsertRef.current({
            id: d.id,
            type: "arrow",
            layerType: "annotation",
            x: 0,
            y: 0,
            points: pts,
            stroke: colorRef.current,
            fill: colorRef.current,
            strokeWidth: 3,
          });
        } else {
          d.node.destroy();
        }
      }
    };

    stage.on("mouseup touchend", finishDraw);
    stage.on("mouseleave", () => {
      finishDraw();
      onBroadcastRef.current(0, 0, false);
    });

    return () => {
      stage.destroy();
      stageRef.current = null;
      layerRef.current = null;
      trRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resize stage when A4 height changes
  useEffect(() => {
    if (!stageRef.current) return;
    stageRef.current.size({ width: widthPx, height: heightPx });
  }, [widthPx, heightPx]);

  // Synchronize React objects -> Konva Layer nodes
  useEffect(() => {
    const layer = layerRef.current;
    const tr = trRef.current;
    if (!layer || !tr) return;

    // Remove existing object nodes (keep Transformer)
    layer.getChildren().forEach((child) => {
      if (child !== tr) child.destroy();
    });

    const visibleObjects = objects.filter((o) => o.layerType === "print" || showAnnotations || active);
    let selectedNode: Konva.Node | null = null;

    const attachInteractiveHandlers = (node: Konva.Node, obj: ContractCanvasObject) => {
      node.draggable(active && tool === "select");
      node.on("click tap", (ev) => {
        if (!activeRef.current || toolRef.current !== "select") return;
        ev.cancelBubble = true;
        setSelectedId(obj.id);
        tr.nodes([node]);
        tr.moveToTop();
        layer.batchDraw();
      });
      node.on("dragend", () => {
        onUpsertRef.current({
          ...obj,
          x: Math.round(node.x()),
          y: Math.round(node.y()),
        });
      });
      node.on("transformend", () => {
        const sx = node.scaleX();
        const sy = node.scaleY();
        node.scaleX(1);
        node.scaleY(1);
        onUpsertRef.current({
          ...obj,
          x: Math.round(node.x()),
          y: Math.round(node.y()),
          width: obj.width ? Math.max(24, Math.round(obj.width * sx)) : undefined,
          height: obj.height ? Math.max(20, Math.round(obj.height * sy)) : undefined,
          rotation: Math.round(node.rotation()),
        });
      });
    };

    for (const obj of visibleObjects) {
      if (obj.type === "pen" && obj.points?.length) {
        const line = new Konva.Line({
          id: obj.id,
          x: obj.x || 0,
          y: obj.y || 0,
          points: obj.points,
          stroke: obj.stroke || "#E7C768",
          strokeWidth: obj.strokeWidth || 3.5,
          tension: 0.4,
          lineCap: "round",
          lineJoin: "round",
          opacity: 0.85,
        });
        attachInteractiveHandlers(line, obj);
        layer.add(line);
        if (obj.id === selectedId) selectedNode = line;
      } else if (obj.type === "rect") {
        const rect = new Konva.Rect({
          id: obj.id,
          x: obj.x,
          y: obj.y,
          width: obj.width || 120,
          height: obj.height || 50,
          rotation: obj.rotation || 0,
          stroke: obj.stroke || "#E7C768",
          strokeWidth: obj.strokeWidth || 2.5,
          fill: obj.fill || "rgba(231, 199, 104, 0.16)",
          cornerRadius: 4,
        });
        attachInteractiveHandlers(rect, obj);
        layer.add(rect);
        if (obj.id === selectedId) selectedNode = rect;
      } else if (obj.type === "arrow" && obj.points?.length) {
        const arrow = new Konva.Arrow({
          id: obj.id,
          x: obj.x || 0,
          y: obj.y || 0,
          points: obj.points,
          stroke: obj.stroke || "#2563EB",
          fill: obj.fill || obj.stroke || "#2563EB",
          strokeWidth: obj.strokeWidth || 3,
          pointerLength: 10,
          pointerWidth: 10,
        });
        attachInteractiveHandlers(arrow, obj);
        layer.add(arrow);
        if (obj.id === selectedId) selectedNode = arrow;
      } else if (obj.type === "sticky") {
        const group = new Konva.Group({
          id: obj.id,
          x: obj.x,
          y: obj.y,
          rotation: obj.rotation || 0,
        });
        const cardW = obj.width || 210;
        const cardH = obj.height || 86;
        const bg = new Konva.Rect({
          width: cardW,
          height: cardH,
          fill: "#FEF3C7",
          stroke: obj.stroke || "#D99E41",
          strokeWidth: 1.5,
          cornerRadius: 10,
          shadowColor: "rgba(0,0,0,0.22)",
          shadowBlur: 8,
          shadowOffsetY: 3,
        });
        const authorTxt = new Konva.Text({
          x: 10,
          y: 7,
          width: cardW - 20,
          text: obj.authorName || "Заметка команды",
          fontSize: 12,
          fontStyle: "bold",
          fill: "#92400E",
        });
        const bodyTxt = new Konva.Text({
          x: 10,
          y: 25,
          width: cardW - 20,
          height: cardH - 32,
          text: obj.text || "",
          fontSize: 13,
          fill: "#1F2937",
          wrap: "word",
        });
        group.add(bg, authorTxt, bodyTxt);
        attachInteractiveHandlers(group, obj);
        layer.add(group);
        if (obj.id === selectedId) selectedNode = group;
      } else if (obj.type === "stamp" && obj.imageUrl) {
        const cached = imageCacheRef.current.get(obj.imageUrl);
        const renderStamp = (imgEl: HTMLImageElement) => {
          const w = obj.width || 150;
          const ratio = imgEl.naturalWidth > 0 ? imgEl.naturalHeight / imgEl.naturalWidth : 0.65;
          const h = obj.height || Math.round(w * ratio);
          const kImg = new Konva.Image({
            id: obj.id,
            image: imgEl,
            x: obj.x,
            y: obj.y,
            width: w,
            height: h,
            rotation: obj.rotation || 0,
          });
          attachInteractiveHandlers(kImg, obj);
          layer.add(kImg);
          if (obj.id === selectedId) {
            tr.nodes([kImg]);
            tr.moveToTop();
          }
          layer.batchDraw();
        };

        if (cached && cached.complete && cached.naturalWidth > 0) {
          renderStamp(cached);
        } else {
          const img = new window.Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            imageCacheRef.current.set(obj.imageUrl!, img);
            renderStamp(img);
          };
          img.src = obj.imageUrl;
        }
      }
    }

    if (active && tool === "select" && selectedNode) {
      tr.nodes([selectedNode]);
      tr.moveToTop();
    } else {
      tr.nodes([]);
    }
    layer.batchDraw();
  }, [objects, active, showAnnotations, tool, selectedId]);

  // Delete key shortcut when canvas selected
  useEffect(() => {
    if (!active || !selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        onDeleteObject(selectedId);
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, selectedId, onDeleteObject]);

  const toolbarContent = active ? (
    <div className="contract-no-print mb-3 p-2.5 rounded-2xl bg-gradient-to-r from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 flex flex-wrap items-center justify-between gap-2 shadow-xl">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["select", MousePointer, "Выбор / Перемещение"],
                ["pen", PenTool, "Маркер"],
                ["rect", Square, "Рамка"],
                ["arrow", ArrowUpRight, "Указатель"],
                ["sticky", StickyNote, "Стикер-заметка"],
              ] as const
            ).map(([tKey, IconComp, label]) => (
              <button
                key={tKey}
                type="button"
                onClick={() => onChangeTool(tKey)}
                className={`px-3 py-1.5 rounded-xl border text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                  tool === tKey
                    ? "border-[#E7C768] text-[#F4EE8E]"
                    : "border-white/25 text-white hover:border-[#E7C768]/60"
                }`}
              >
                <IconComp className="w-4 h-4 text-[#E7C768]" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              {CANVAS_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChangeStrokeColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                    strokeColor === hex ? "border-[#F4EE8E] scale-110" : "border-white/50"
                  }`}
                  title="Цвет пометки"
                />
              ))}
            </div>

            {selectedId && (
              <button
                type="button"
                onClick={() => {
                  onDeleteObject(selectedId);
                  setSelectedId(null);
                }}
                className="px-3 py-1.5 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Удалить элемент</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClearAnnotations}
              className="px-3 py-1.5 rounded-xl border border-white/25 text-white text-[14px] font-semibold hover:border-[#E7C768] flex items-center gap-1 cursor-pointer"
            >
              <Eraser className="w-4 h-4 text-[#E7C768]" />
              <span>Очистить пометки</span>
            </button>
          </div>
        </div>
  ) : null;

  return (
    <>
      {toolbarContent && (toolbarHost ? createPortal(toolbarContent, toolbarHost) : toolbarContent)}

      {/* Слой Konva Canvas и чужих курсоров поверх листа А4 */}
      <div
        className={`absolute inset-0 z-20 ${active ? "pointer-events-auto" : "pointer-events-none"}`}
        style={{ width: `${widthPx}px`, height: `${heightPx}px` }}
      >
        <div ref={containerRef} className="w-full h-full" />

        {/* Живые указатели мыши коллег на канве */}
        {remotePointers.map((rp) => (
          <div
            key={rp.employerId}
            style={{
              transform: `translate3d(${rp.x}px, ${rp.y}px, 0)`,
              borderColor: rp.color,
            }}
            className="pointer-events-none absolute top-0 left-0 z-30 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#132E47] border-2 text-white text-[14px] font-semibold shadow-lg transition-transform duration-75"
          >
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: rp.color }} />
            <span>{rp.name}</span>
          </div>
        ))}
      </div>

      {/* Модальное окно ввода текста для стикера (без window.prompt) */}
      {stickyDraft && typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[2700] flex items-center justify-center p-4 bg-[#0B1E30]/75 backdrop-blur-sm"
            onClick={() => setStickyDraft(null)}
          >
            <div
              className="w-full max-w-md bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 space-y-3 text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold text-[#F4EE8E]">Добавить стикер на канву</h4>
                <button
                  type="button"
                  onClick={() => setStickyDraft(null)}
                  className="p-1.5 rounded-xl border border-white/25 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <textarea
                rows={3}
                value={stickyDraft.text}
                onChange={(e) => setStickyDraft((p) => (p ? { ...p, text: e.target.value } : null))}
                placeholder="Напишите комментарий или правку для команды..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStickyDraft(null)}
                  className="px-4 py-2 rounded-xl border border-white/25 text-[14px] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={!stickyDraft.text.trim()}
                  onClick={() => {
                    if (!stickyDraft.text.trim()) return;
                    onUpsertObject({
                      id: `sticky-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      type: "sticky",
                      layerType: "annotation",
                      x: stickyDraft.x,
                      y: stickyDraft.y,
                      width: 210,
                      height: 92,
                      stroke: strokeColor,
                      text: stickyDraft.text.trim(),
                    });
                    setStickyDraft(null);
                    onChangeTool("select");
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold disabled:opacity-50 cursor-pointer"
                >
                  Разместить стикер
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
