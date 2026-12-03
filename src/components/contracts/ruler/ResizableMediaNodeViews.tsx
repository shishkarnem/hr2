import React, { useEffect, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Lock,
  Move,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Unlock,
} from "lucide-react";
import {
  CONTRACT_MM_TO_PX,
  getMediaMacroDefaultPx,
} from "@/lib/contracts/contractMacros";
import type { ImageDisplayMode } from "../tiptapExtensions";

const MEDIA_LABELS: Record<string, string> = {
  "company.logo_img": "Логотип компании",
  "company.seal_img": "Печать компании",
  "company.signature_img": "Подпись руководителя",
  "candidate.signature_img": "Подпись кандидата",
};

function pxToMmRounded(px: number): number {
  return Math.max(1, Math.round(px / CONTRACT_MM_TO_PX));
}

function mmToPxRounded(mm: number): number {
  return Math.max(16, Math.round(mm * CONTRACT_MM_TO_PX));
}

type HandleDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const HANDLES: Array<{ dir: HandleDir; cls: string; cursor: string }> = [
  { dir: "nw", cls: "-top-1.5 -left-1.5", cursor: "nwse-resize" },
  { dir: "n", cls: "-top-1.5 left-1/2 -translate-x-1/2", cursor: "ns-resize" },
  { dir: "ne", cls: "-top-1.5 -right-1.5", cursor: "nesw-resize" },
  { dir: "e", cls: "top-1/2 -right-1.5 -translate-y-1/2", cursor: "ew-resize" },
  { dir: "se", cls: "-bottom-1.5 -right-1.5", cursor: "nwse-resize" },
  { dir: "s", cls: "-bottom-1.5 left-1/2 -translate-x-1/2", cursor: "ns-resize" },
  { dir: "sw", cls: "-bottom-1.5 -left-1.5", cursor: "nesw-resize" },
  { dir: "w", cls: "top-1/2 -left-1.5 -translate-y-1/2", cursor: "ew-resize" },
];

export function ResizableImageNodeView({
  node,
  editor,
  getPos,
  updateAttributes,
  selected,
  deleteNode,
}: NodeViewProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [lockAspect, setLockAspect] = useState<boolean>(
    node.attrs.lockAspect !== false
  );

  const parsedW = parseFloat(String(node.attrs.width || "151")) || 151;
  const rawH = node.attrs.height ? parseFloat(String(node.attrs.height)) : 0;
  const align = String(node.attrs.align || "inline");
  const displayMode = String(node.attrs.displayMode || "inline") as ImageDisplayMode;
  const posX = Math.round(Number(node.attrs.posX || 0));
  const posY = Math.round(Number(node.attrs.posY || 0));
  const opacity =
    typeof node.attrs.opacity === "number" && Number.isFinite(node.attrs.opacity)
      ? Math.max(0.1, Math.min(1, node.attrs.opacity))
      : 1;
  const rotation = Number.isFinite(Number(node.attrs.rotation)) ? Number(node.attrs.rotation) : 0;
  const marginMm = Number.isFinite(Number(node.attrs.marginMm)) ? Number(node.attrs.marginMm) : 4;
  const marginPx = Math.round(marginMm * CONTRACT_MM_TO_PX);
  const isFreePos = displayMode === "behind-text" || displayMode === "in-front";

  const openImageModal = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    const pos = typeof getPos === "function" ? getPos() : -1;
    if (typeof pos !== "number" || pos < 0) return;
    (editor?.storage as any)?.contractUi?.onEditImage?.({
      pos,
      attrs: { ...node.attrs },
    });
  };

  const switchDisplayMode = (nextMode: ImageDisplayMode) => {
    const patch: Record<string, any> = { displayMode: nextMode };
    if ((nextMode === "behind-text" || nextMode === "in-front") && posX === 0 && posY === 0) {
      const imgEl = imgRef.current;
      const pmEl = editor?.view?.dom as HTMLElement | undefined;
      if (imgEl && pmEl) {
        const imgRect = imgEl.getBoundingClientRect();
        const pmRect = pmEl.getBoundingClientRect();
        patch.posX = Math.max(0, Math.round(imgRect.left - pmRect.left));
        patch.posY = Math.max(0, Math.round(imgRect.top - pmRect.top));
      } else {
        patch.posX = mmToPxRounded(40);
        patch.posY = mmToPxRounded(25);
      }
    }
    if (nextMode === "break-text" && align === "inline") {
      patch.align = "center";
    }
    updateAttributes(patch);
  };

  const startResize = (dir: HandleDir, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const rect = imgRef.current?.getBoundingClientRect();
    const startW = Math.max(24, rect ? rect.width : parsedW);
    const startH = Math.max(18, rect ? rect.height : rawH || startW * 0.65);
    const ratio = startW / Math.max(1, startH);
    const startX = e.clientX;
    const startY = e.clientY;
    const isCorner = dir.length === 2;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let nextW = startW;
      let nextH = startH;

      if (dir.includes("e")) nextW = Math.max(24, Math.min(720, startW + dx));
      if (dir.includes("w")) nextW = Math.max(24, Math.min(720, startW - dx));
      if (dir.includes("s")) nextH = Math.max(18, Math.min(720, startH + dy));
      if (dir.includes("n")) nextH = Math.max(18, Math.min(720, startH - dy));

      if (lockAspect && isCorner) {
        nextH = Math.max(18, Math.round(nextW / ratio));
      }

      updateAttributes({
        width: `${Math.round(nextW)}px`,
        height: `${Math.round(nextH)}px`,
      });
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startDragMove = (e: React.MouseEvent) => {
    if (!isFreePos) return;
    e.preventDefault();
    e.stopPropagation();
    const pos = typeof getPos === "function" ? getPos() : -1;
    if (typeof pos === "number" && pos >= 0) {
      editor?.commands.setNodeSelection(pos);
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = posX;
    const startY = posY;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      updateAttributes({
        posX: Math.max(-40, Math.min(720, Math.round(startX + dx))),
        posY: Math.max(-20, Math.min(4800, Math.round(startY + dy))),
      });
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const wMm = pxToMmRounded(parsedW);
  const hMm = pxToMmRounded(rawH || parsedW * 0.65);

  let wrapperClass = "inline-block align-middle mx-0.5";
  let wrapperStyle: React.CSSProperties = {};

  if (displayMode === "wrap-left") {
    wrapperClass = "block select-none";
    wrapperStyle = { float: "left", margin: `2px ${marginPx}px ${marginPx}px 0` };
  } else if (displayMode === "wrap-right") {
    wrapperClass = "block select-none";
    wrapperStyle = { float: "right", margin: `2px 0 ${marginPx}px ${marginPx}px` };
  } else if (displayMode === "break-text") {
    wrapperClass =
      align === "center"
        ? "flex justify-center clear-both"
        : align === "right"
        ? "flex justify-end clear-both"
        : "flex justify-start clear-both";
    wrapperStyle = { marginTop: `${marginPx}px`, marginBottom: `${marginPx}px` };
  } else if (displayMode === "behind-text") {
    // ВАЖНО: zIndex намеренно не задаётся на обёртке, чтобы img с zIndex: -1 лёг под текст внутри .ProseMirror,
    // а ручки и панель управления остались поверх текста.
    wrapperClass = "select-none";
    wrapperStyle = {
      position: "absolute",
      left: `${posX}px`,
      top: `${posY}px`,
    };
  } else if (displayMode === "in-front") {
    wrapperClass = "select-none";
    wrapperStyle = {
      position: "absolute",
      left: `${posX}px`,
      top: `${posY}px`,
      zIndex: 25,
    };
  } else if (align === "center") {
    wrapperClass = "flex justify-center my-1";
  } else if (align === "right") {
    wrapperClass = "flex justify-end my-1";
  } else if (align === "left") {
    wrapperClass = "flex justify-start my-1";
  }

  return (
    <NodeViewWrapper as="span" className={wrapperClass} style={wrapperStyle}>
      <span
        onDoubleClick={openImageModal}
        className={`relative inline-block group select-none ${
          selected ? "ring-2 ring-[#D99E41] ring-offset-1 rounded" : ""
        }`}
        contentEditable={false}
      >
        <img
          ref={imgRef}
          src={node.attrs.src}
          alt={node.attrs.alt || ""}
          draggable={false}
          onMouseDown={isFreePos ? startDragMove : undefined}
          style={{
            width: node.attrs.width || "151px",
            height: node.attrs.height && node.attrs.height !== "auto" ? node.attrs.height : "auto",
            objectFit: "contain",
            display: "block",
            background: "transparent",
            opacity,
            transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
            transformOrigin: "center center",
            position: displayMode === "behind-text" ? "relative" : undefined,
            zIndex: displayMode === "behind-text" ? -1 : undefined,
            cursor: isFreePos ? "move" : "pointer",
          }}
        />

        {/* Незаметная ручка выбора и перетаскивания для режима «За текстом», если текст перекрывает центр картинки */}
        {isFreePos && (
          <button
            type="button"
            onMouseDown={startDragMove}
            title="Перетащить изображение по листу (или двойной клик для настроек)"
            className="contract-no-print absolute -top-2.5 -left-2.5 z-20 w-6 h-6 rounded-full bg-[#132E47]/85 border border-[#E7C768] text-[#F4EE8E] flex items-center justify-center shadow opacity-75 hover:opacity-100 cursor-move"
          >
            <Move className="w-3.5 h-3.5" />
          </button>
        )}

        {selected && (
          <>
            {HANDLES.map((h) => (
              <span
                key={h.dir}
                onMouseDown={(e) => startResize(h.dir, e)}
                style={{ cursor: h.cursor }}
                title="Потяните сторону или угол для изменения размера"
                className={`contract-no-print absolute w-3 h-3 rounded-sm bg-[#F4EE8E] border border-[#17344F] shadow z-30 ${h.cls}`}
              />
            ))}

            {/* Плавающая панель быстрых настроек и открытия окна с предпросмотром */}
            <div
              onMouseDown={(e) => e.stopPropagation()}
              className="contract-no-print absolute left-0 bottom-full mb-2 z-40 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/85 text-white text-[14px] shadow-2xl min-w-[340px]"
            >
              <span className="font-mono text-[#F4EE8E] font-bold">
                {wMm}×{hMm} мм
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !lockAspect;
                  setLockAspect(next);
                  updateAttributes({ lockAspect: next });
                }}
                title={lockAspect ? "Пропорции углов сохраняются" : "Свободное изменение"}
                className="p-1 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
              >
                {lockAspect ? <Lock className="w-3.5 h-3.5 text-[#E7C768]" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  const p = mmToPxRounded(40);
                  updateAttributes({ width: `${p}px`, height: `${p}px` });
                }}
                className="px-2 py-0.5 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
                title="Установить размер круглой печати 40×40 мм"
              >
                40мм
              </button>
              <button
                type="button"
                onClick={() =>
                  updateAttributes({
                    width: `${mmToPxRounded(55)}px`,
                    height: `${mmToPxRounded(24)}px`,
                  })
                }
                className="px-2 py-0.5 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
                title="Размер подписи 55×24 мм"
              >
                55×24
              </button>

              <button
                type="button"
                onClick={() => switchDisplayMode("inline")}
                className={`px-2 py-0.5 rounded-lg border cursor-pointer ${
                  displayMode === "inline" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20"
                }`}
              >
                В тексте
              </button>
              <button
                type="button"
                onClick={() => switchDisplayMode("wrap-left")}
                className={`px-2 py-0.5 rounded-lg border cursor-pointer ${
                  displayMode === "wrap-left" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20"
                }`}
              >
                Обтекание
              </button>
              <button
                type="button"
                onClick={() => switchDisplayMode("behind-text")}
                className={`px-2 py-0.5 rounded-lg border cursor-pointer ${
                  displayMode === "behind-text" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20"
                }`}
              >
                За текстом
              </button>
              <button
                type="button"
                onClick={() => switchDisplayMode("in-front")}
                className={`px-2 py-0.5 rounded-lg border cursor-pointer ${
                  displayMode === "in-front" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20"
                }`}
              >
                Перед текстом
              </button>

              {displayMode === "break-text" && (
                <>
                  <button
                    type="button"
                    onClick={() => updateAttributes({ align: "left" })}
                    className={`p-1 rounded-lg border cursor-pointer ${align === "left" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20"}`}
                    title="По левому краю"
                  >
                    <AlignLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAttributes({ align: "center" })}
                    className={`p-1 rounded-lg border cursor-pointer ${align === "center" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20"}`}
                    title="По центру"
                  >
                    <AlignCenter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAttributes({ align: "right" })}
                    className={`p-1 rounded-lg border cursor-pointer ${align === "right" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20"}`}
                    title="По правому краю"
                  >
                    <AlignRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => updateAttributes({ height: "auto" })}
                className="p-1 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
                title="Сбросить высоту по пропорциям"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={openImageModal}
                className="px-2.5 py-0.5 rounded-lg bg-[#E7C768] text-[#132E47] font-bold flex items-center gap-1 cursor-pointer"
                title="Открыть предпросмотр, обтекание, поворот и точные координаты"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Настройки</span>
              </button>

              <button
                type="button"
                onClick={() => deleteNode()}
                className="p-1 rounded-lg border border-white/25 hover:border-[#E7C768] text-white cursor-pointer"
                title="Удалить элемент"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#E7C768]" />
              </button>
            </div>
          </>
        )}
      </span>
    </NodeViewWrapper>
  );
}

export function MacroTokenNodeView({
  node,
  editor,
  getPos,
  updateAttributes,
  selected,
  deleteNode,
}: NodeViewProps) {
  const key = String(node.attrs.macro || "");
  const isMedia = key in MEDIA_LABELS;
  const [, setMediaTick] = useState(0);

  useEffect(() => {
    if (!isMedia || !editor) return;
    const onTx = ({ transaction }: { transaction: any }) => {
      if (transaction?.getMeta?.("macroMediaUpdated")) {
        setMediaTick((n) => n + 1);
      }
    };
    editor.on("transaction", onTx);
    return () => {
      editor.off("transaction", onTx);
    };
  }, [editor, isMedia]);

  const openMacroModal = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const pos = typeof getPos === "function" ? getPos() : -1;
    if (typeof pos !== "number" || pos < 0) return;
    (editor?.storage as any)?.contractUi?.onEditMacro?.({
      pos,
      macro: key,
      widthPx: node.attrs.widthPx ? Number(node.attrs.widthPx) : null,
      heightPx: node.attrs.heightPx ? Number(node.attrs.heightPx) : null,
    });
  };

  if (!isMedia) {
    return (
      <NodeViewWrapper
        as="span"
        onClick={openMacroModal}
        title="Нажмите, чтобы редактировать, заменить или удалить макрос"
        className={`contract-macro-chip cursor-pointer ${selected ? "ring-2 ring-[#D99E41]" : ""}`}
        contentEditable={false}
      >
        {`{{${key}}}`}
      </NodeViewWrapper>
    );
  }

  const defaults = getMediaMacroDefaultPx(key);
  const wPx = Number(node.attrs.widthPx || defaults.widthPx);
  const hPx = Number(node.attrs.heightPx || defaults.heightPx);
  const wMm = pxToMmRounded(wPx);
  const hMm = pxToMmRounded(hPx);
  const previewUrl: string = String((editor?.storage as any)?.macroToken?.mediaUrls?.[key] || "").trim();

  const startResize = (dir: HandleDir, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const startW = wPx;
    const startH = hPx;
    const startX = e.clientX;
    const startY = e.clientY;

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let nextW = startW;
      let nextH = startH;

      if (dir.includes("e")) nextW = Math.max(36, Math.min(520, startW + dx));
      if (dir.includes("w")) nextW = Math.max(36, Math.min(520, startW - dx));
      if (dir.includes("s")) nextH = Math.max(24, Math.min(420, startH + dy));
      if (dir.includes("n")) nextH = Math.max(24, Math.min(420, startH - dy));

      updateAttributes({
        widthPx: Math.round(nextW),
        heightPx: Math.round(nextH),
      });
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <NodeViewWrapper
      as="span"
      onDoubleClick={openMacroModal}
      style={{
        width: `${wPx}px`,
        height: `${hPx}px`,
      }}
      contentEditable={false}
      className={`relative inline-flex flex-col items-center justify-center align-middle mx-1 my-0.5 rounded-lg border-2 border-dashed select-none text-center px-1.5 transition overflow-visible ${
        selected
          ? "border-[#D99E41] bg-[#FEF3C7]/70 ring-2 ring-[#E7C768]"
          : previewUrl
          ? "border-amber-500/45 bg-transparent hover:border-[#D99E41]"
          : "border-amber-600/70 bg-amber-50/85 hover:border-[#D99E41]"
      }`}
    >
      {previewUrl ? (
        <>
          <img
            src={previewUrl}
            alt={MEDIA_LABELS[key]}
            draggable={false}
            className="w-full h-full object-contain pointer-events-none"
          />
          <span className="contract-no-print absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 rounded bg-[#17344F]/90 text-[#F4EE8E] text-[9px] font-mono whitespace-nowrap pointer-events-none">
            {wMm}×{hMm} мм
          </span>
        </>
      ) : (
        <>
          <span className="text-[11px] leading-tight font-bold text-amber-950 pointer-events-none">
            {MEDIA_LABELS[key]}
          </span>
          <span className="text-[10px] leading-tight text-amber-900 font-mono pointer-events-none">
            {wMm}×{hMm} мм
          </span>
        </>
      )}

      {selected && (
        <>
          {HANDLES.map((h) => (
            <span
              key={h.dir}
              onMouseDown={(e) => startResize(h.dir, e)}
              style={{ cursor: h.cursor }}
              title="Потяните, чтобы изменить размер подписи/печати на листе"
              className={`contract-no-print absolute w-3 h-3 rounded-sm bg-[#F4EE8E] border border-[#17344F] shadow z-30 ${h.cls}`}
            />
          ))}

          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="contract-no-print absolute left-0 bottom-full mb-2 z-40 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/80 text-white text-[14px] shadow-xl whitespace-nowrap"
          >
            <span className="font-mono text-[#F4EE8E] font-bold">
              {MEDIA_LABELS[key]}: {wMm}×{hMm} мм
            </span>
            {key === "company.seal_img" ? (
              <>
                {[38, 40, 42, 45].map((mm) => (
                  <button
                    key={mm}
                    type="button"
                    onClick={() =>
                      updateAttributes({
                        widthPx: mmToPxRounded(mm),
                        heightPx: mmToPxRounded(mm),
                      })
                    }
                    className="px-2 py-0.5 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
                  >
                    {mm}мм
                  </button>
                ))}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    updateAttributes({
                      widthPx: mmToPxRounded(45),
                      heightPx: mmToPxRounded(20),
                    })
                  }
                  className="px-2 py-0.5 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
                >
                  45×20мм
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateAttributes({
                      widthPx: mmToPxRounded(55),
                      heightPx: mmToPxRounded(24),
                    })
                  }
                  className="px-2 py-0.5 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
                >
                  55×24мм
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateAttributes({
                      widthPx: mmToPxRounded(70),
                      heightPx: mmToPxRounded(28),
                    })
                  }
                  className="px-2 py-0.5 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
                >
                  70×28мм
                </button>
              </>
            )}
            <button
              type="button"
              onClick={openMacroModal}
              className="px-2.5 py-0.5 rounded-lg bg-[#E7C768] text-[#132E47] font-bold flex items-center gap-1 cursor-pointer"
              title="Настроить или заменить макрос"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Настроить</span>
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              className="p-1 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer"
              title="Удалить макрос"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#E7C768]" />
            </button>
          </div>
        </>
      )}
    </NodeViewWrapper>
  );
}
