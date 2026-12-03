import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Image as ImageIcon,
  Layers,
  Lock,
  Move,
  RotateCcw,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { CONTRACT_MM_TO_PX } from "@/lib/contracts/contractMacros";
import type { ImageDisplayMode } from "../tiptapExtensions";

export interface ImageEditPayload {
  pos: number;
  attrs: Record<string, any>;
}

interface ImageEditModalProps {
  payload: ImageEditPayload | null;
  onClose: () => void;
  onSave: (pos: number, nextAttrs: Record<string, any>) => void;
  onDelete: (pos: number) => void;
}

const DISPLAY_MODES: Array<{
  mode: ImageDisplayMode;
  title: string;
  desc: string;
}> = [
  { mode: "inline", title: "В тексте", desc: "Внутри строки как символ" },
  { mode: "wrap-left", title: "Обтекание слева", desc: "Текст обтекает справа" },
  { mode: "wrap-right", title: "Обтекание справа", desc: "Текст обтекает слева" },
  { mode: "break-text", title: "Разрыв текста", desc: "Отдельная строка сверху и снизу" },
  { mode: "behind-text", title: "За текстом", desc: "Подложка под буквами" },
  { mode: "in-front", title: "Перед текстом", desc: "Поверх текста и подписей" },
];

function pxToMm(px: number): number {
  return Math.max(1, Math.round(px / CONTRACT_MM_TO_PX));
}

function mmToPx(mm: number): number {
  return Math.max(16, Math.round(mm * CONTRACT_MM_TO_PX));
}

const PREVIEW_WIDTH_PX = 310;
const A4_BODY_WIDTH_MM = 173; // ~210 - 22 - 15
const PREVIEW_SCALE = PREVIEW_WIDTH_PX / (A4_BODY_WIDTH_MM * CONTRACT_MM_TO_PX);

export default function ImageEditModal({
  payload,
  onClose,
  onSave,
  onDelete,
}: ImageEditModalProps) {
  const [widthPx, setWidthPx] = useState(151);
  const [heightPx, setHeightPx] = useState(151);
  const [autoHeight, setAutoHeight] = useState(true);
  const [lockAspect, setLockAspect] = useState(true);
  const [displayMode, setDisplayMode] = useState<ImageDisplayMode>("inline");
  const [align, setAlign] = useState<"inline" | "left" | "center" | "right">("inline");
  const [posX, setPosX] = useState(0);
  const [posY, setPosY] = useState(0);
  const [opacity, setOpacity] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [marginMm, setMarginMm] = useState(4);
  const [naturalRatio, setNaturalRatio] = useState(1.4);

  const previewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!payload) return;
    const a = payload.attrs || {};
    const w = Math.max(20, parseFloat(String(a.width || "151")) || 151);
    const hasAutoH = !a.height || a.height === "auto";
    const h = hasAutoH ? Math.round(w * 0.7) : Math.max(16, parseFloat(String(a.height)) || 100);
    setWidthPx(Math.round(w));
    setHeightPx(Math.round(h));
    setAutoHeight(hasAutoH);
    setLockAspect(a.lockAspect !== false);
    setDisplayMode((a.displayMode || "inline") as ImageDisplayMode);
    setAlign((a.align || "inline") as any);
    setPosX(Math.round(Number(a.posX || 0)));
    setPosY(Math.round(Number(a.posY || 0)));
    setOpacity(
      typeof a.opacity === "number" && Number.isFinite(a.opacity)
        ? Math.max(0.1, Math.min(1, a.opacity))
        : 1
    );
    setRotation(Number.isFinite(Number(a.rotation)) ? Number(a.rotation) : 0);
    setMarginMm(Number.isFinite(Number(a.marginMm)) ? Number(a.marginMm) : 4);
    setNaturalRatio(w / Math.max(1, h));
  }, [payload]);

  if (!payload || typeof document === "undefined") return null;

  const src = String(payload.attrs?.src || "");
  const alt = String(payload.attrs?.alt || "Изображение");
  const wMm = pxToMm(widthPx);
  const hMm = pxToMm(heightPx);

  const updateWidthMm = (nextMm: number) => {
    const clampedMm = Math.max(6, Math.min(195, Math.round(nextMm || 10)));
    const nextW = mmToPx(clampedMm);
    setWidthPx(nextW);
    if (lockAspect && naturalRatio > 0) {
      setHeightPx(Math.max(16, Math.round(nextW / naturalRatio)));
      setAutoHeight(false);
    }
  };

  const updateHeightMm = (nextMm: number) => {
    const clampedMm = Math.max(5, Math.min(260, Math.round(nextMm || 10)));
    const nextH = mmToPx(clampedMm);
    setHeightPx(nextH);
    setAutoHeight(false);
    if (lockAspect && naturalRatio > 0) {
      setWidthPx(Math.max(16, Math.round(nextH * naturalRatio)));
    }
  };

  const handleSelectMode = (mode: ImageDisplayMode) => {
    setDisplayMode(mode);
    if ((mode === "behind-text" || mode === "in-front") && posX === 0 && posY === 0) {
      setPosX(mmToPx(45));
      setPosY(mmToPx(28));
    }
    if (mode === "break-text" && align === "inline") {
      setAlign("center");
    }
  };

  const startPreviewDrag = (e: React.MouseEvent) => {
    if (displayMode !== "behind-text" && displayMode !== "in-front") return;
    e.preventDefault();
    e.stopPropagation();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = posX;
    const startY = posY;

    const onMove = (ev: MouseEvent) => {
      const dxReal = (ev.clientX - startClientX) / PREVIEW_SCALE;
      const dyReal = (ev.clientY - startClientY) / PREVIEW_SCALE;
      setPosX(Math.max(-40, Math.min(680, Math.round(startX + dxReal))));
      setPosY(Math.max(-20, Math.min(980, Math.round(startY + dyReal))));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const previewImgW = Math.max(18, Math.round(widthPx * PREVIEW_SCALE));
  const previewImgH = Math.max(14, Math.round(heightPx * PREVIEW_SCALE));
  const previewMargin = Math.max(2, Math.round(marginMm * CONTRACT_MM_TO_PX * PREVIEW_SCALE));
  const previewLeft = Math.round(posX * PREVIEW_SCALE);
  const previewTop = Math.round(posY * PREVIEW_SCALE);

  const previewImgStyle: React.CSSProperties = {
    width: `${previewImgW}px`,
    height: autoHeight ? "auto" : `${previewImgH}px`,
    maxWidth: "100%",
    objectFit: "contain",
    opacity,
    transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
    transformOrigin: "center center",
    outline: "1.5px dashed #D99E41",
    borderRadius: "4px",
  };

  const renderPreviewImageEl = (extraStyle: React.CSSProperties = {}) => (
    <img
      src={src}
      alt={alt}
      draggable={false}
      onLoad={(e) => {
        const img = e.currentTarget;
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          setNaturalRatio(img.naturalWidth / img.naturalHeight);
        }
      }}
      onMouseDown={startPreviewDrag}
      style={{
        ...previewImgStyle,
        ...extraStyle,
        cursor: displayMode === "behind-text" || displayMode === "in-front" ? "move" : "default",
      }}
    />
  );

  const isFreePos = displayMode === "behind-text" || displayMode === "in-front";

  return createPortal(
    <div
      className="fixed inset-0 z-[2750] flex items-center justify-center p-2 sm:p-4 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[94vh] flex flex-col bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/80 rounded-3xl p-4 sm:p-6 space-y-4 text-white text-[14px] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/20 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#E7C768] shrink-0" />
              <span>Формат, положение и обтекание изображения</span>
            </h3>
            <p className="text-[14px] text-white/80 mt-0.5">
              Настройте точные размеры в миллиметрах, слой показа (за текстом, перед текстом, обтекание) и проверьте вид на листе.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 hover:border-[#E7C768] text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-gold-scrollbar pr-1 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Левая колонка: Живой предпросмотр положения на листе А4 */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="rounded-2xl border border-[#E7C768]/50 bg-[#0F263D]/80 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#F4EE8E] flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#E7C768]" />
                  <span>Предпросмотр на листе А4</span>
                </span>
                <span className="font-mono text-[14px] text-white/85">
                  {wMm}×{hMm} мм
                </span>
              </div>

              <div
                ref={previewRef}
                style={{ width: `${PREVIEW_WIDTH_PX}px`, isolation: "isolate" }}
                className="mx-auto relative bg-white text-slate-900 rounded-xl shadow-lg border border-slate-300 p-4 min-h-[340px] overflow-hidden text-[11px] leading-relaxed select-none"
              >
                {isFreePos && (
                  <div
                    style={{
                      position: "absolute",
                      left: `${Math.max(0, Math.min(PREVIEW_WIDTH_PX - 28, previewLeft))}px`,
                      top: `${Math.max(0, Math.min(300, previewTop))}px`,
                      zIndex: displayMode === "behind-text" ? -1 : 25,
                    }}
                  >
                    {renderPreviewImageEl()}
                  </div>
                )}

                <p className="font-bold text-center text-[12px] mb-2">
                  ДОГОВОР ОКАЗАНИЯ УСЛУГ № ДОГ-2026
                </p>

                <p className="mb-2 text-justify">
                  1.1. Заказчик поручает, а Исполнитель обязуется оказать услуги качественно и в срок.{" "}
                  {displayMode === "inline" && renderPreviewImageEl({ display: "inline-block", verticalAlign: "middle", margin: "0 4px" })}{" "}
                  Стороны подтверждают, что все реквизиты, подписи и оттиски печатей в настоящем разделе имеют полную юридическую силу.
                </p>

                {displayMode === "wrap-left" &&
                  renderPreviewImageEl({ float: "left", margin: `2px ${previewMargin}px ${previewMargin}px 0` })}
                {displayMode === "wrap-right" &&
                  renderPreviewImageEl({ float: "right", margin: `2px 0 ${previewMargin}px ${previewMargin}px` })}

                {displayMode === "break-text" && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent:
                        align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
                      margin: `${previewMargin}px 0`,
                    }}
                  >
                    {renderPreviewImageEl()}
                  </div>
                )}

                <p className="mb-2 text-justify">
                  2.1. Вознаграждение выплачивается на основании подписанного акта выполненных работ в течение пяти банковских дней с даты согласования результата.
                </p>
                <p className="mb-2 text-justify">
                  3.1. Настоящий документ может подписываться простой электронной подписью и графическим оттиском печати уполномоченного представителя.
                </p>
                <div className="clear-both pt-2 border-t border-slate-200 flex justify-between text-[10px] text-slate-600">
                  <span>Заказчик: _________</span>
                  <span>Исполнитель: _________</span>
                </div>
              </div>

              <div className="text-[14px] text-white/85 flex flex-wrap items-center justify-between gap-2">
                {isFreePos ? (
                  <span className="flex items-center gap-1.5 text-[#F4EE8E]">
                    <Move className="w-4 h-4 shrink-0" />
                    <span>Перетащите картинку прямо в предпросмотре (X: {pxToMm(posX)} мм, Y: {pxToMm(posY)} мм)</span>
                  </span>
                ) : (
                  <span>Режим: {DISPLAY_MODES.find((d) => d.mode === displayMode)?.title}</span>
                )}
              </div>
            </div>
          </div>

          {/* Правая колонка: Настройки формата, размеров и положения */}
          <div className="lg:col-span-7 space-y-4">
            {/* 1. Обтекание и слой показа */}
            <div className="rounded-2xl border border-white/20 bg-[#0F263D]/60 p-3.5 space-y-2.5">
              <div className="font-semibold text-[#F4EE8E]">
                Формат показа и обтекание текстом (как в Google Документах)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DISPLAY_MODES.map((item) => {
                  const active = displayMode === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() => handleSelectMode(item.mode)}
                      className={`text-left rounded-xl border p-2.5 transition cursor-pointer ${
                        active
                          ? "border-[#E7C768] bg-[#132E47] ring-1 ring-[#E7C768]"
                          : "border-white/20 bg-[#132E47]/40 hover:border-[#E7C768]/70"
                      }`}
                    >
                      <div className={`font-semibold text-[14px] ${active ? "text-[#F4EE8E]" : "text-white"}`}>
                        {item.title}
                      </div>
                      <div className="text-[14px] text-white/75">{item.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Размеры в мм */}
            <div className="rounded-2xl border border-white/20 bg-[#0F263D]/60 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#F4EE8E]">Размеры на листе А4</span>
                <button
                  type="button"
                  onClick={() => setLockAspect((v) => !v)}
                  className="px-3 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] flex items-center gap-1.5 cursor-pointer"
                >
                  {lockAspect ? <Lock className="w-4 h-4 text-[#E7C768]" /> : <Unlock className="w-4 h-4" />}
                  <span>{lockAspect ? "Пропорции сохраняются" : "Свободные стороны"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-white/85 block">Ширина (мм) — {widthPx} px</span>
                  <input
                    type="number"
                    min={6}
                    max={195}
                    value={wMm}
                    onChange={(e) => updateWidthMm(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-[#0F263D] border border-white/25 text-white text-[14px] focus:outline-none focus:border-[#E7C768]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-white/85 block">Высота (мм) — {heightPx} px</span>
                  <input
                    type="number"
                    min={5}
                    max={260}
                    value={hMm}
                    onChange={(e) => updateHeightMm(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-[#0F263D] border border-white/25 text-white text-[14px] focus:outline-none focus:border-[#E7C768]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const p = mmToPx(40);
                    setWidthPx(p);
                    setHeightPx(p);
                    setAutoHeight(false);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                >
                  Печать 40×40 мм
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWidthPx(mmToPx(55));
                    setHeightPx(mmToPx(24));
                    setAutoHeight(false);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                >
                  Подпись 55×24 мм
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWidthPx(mmToPx(60));
                    setHeightPx(mmToPx(24));
                    setAutoHeight(false);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                >
                  Логотип 60×24 мм
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoHeight(true);
                    setHeightPx(Math.max(16, Math.round(widthPx / Math.max(0.2, naturalRatio))));
                  }}
                  className="px-3 py-1.5 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-[#E7C768]" />
                  <span>Исходные пропорции</span>
                </button>
              </div>
            </div>

            {/* 3. Положение, выравнивание и координаты */}
            <div className="rounded-2xl border border-white/20 bg-[#0F263D]/60 p-3.5 space-y-3">
              <div className="font-semibold text-[#F4EE8E]">Положение, поворот и прозрачность</div>

              {displayMode === "break-text" && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-white/85 mr-1">Выравнивание:</span>
                  {[
                    { k: "left", label: "Слева", Icon: AlignLeft },
                    { k: "center", label: "По центру", Icon: AlignCenter },
                    { k: "right", label: "Справа", Icon: AlignRight },
                  ].map(({ k, label, Icon }) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setAlign(k as any)}
                      className={`px-3 py-1.5 rounded-xl border text-[14px] flex items-center gap-1.5 cursor-pointer ${
                        align === k ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/25 text-white"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}

              {(displayMode === "wrap-left" || displayMode === "wrap-right" || displayMode === "break-text") && (
                <label className="block space-y-1">
                  <span className="text-white/85 block">Отступ от текста: {marginMm} мм</span>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    value={marginMm}
                    onChange={(e) => setMarginMm(Number(e.target.value))}
                    className="w-full accent-[#E7C768]"
                  />
                </label>
              )}

              {isFreePos && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-white/85 block">Позиция X от левого поля (мм)</span>
                    <input
                      type="number"
                      min={-15}
                      max={185}
                      value={pxToMm(posX)}
                      onChange={(e) => setPosX(Math.round((Number(e.target.value) || 0) * CONTRACT_MM_TO_PX))}
                      className="w-full px-3 py-2 rounded-xl bg-[#0F263D] border border-white/25 text-white text-[14px] focus:outline-none focus:border-[#E7C768]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-white/85 block">Позиция Y от верхнего поля (мм)</span>
                    <input
                      type="number"
                      min={-15}
                      max={270}
                      value={pxToMm(posY)}
                      onChange={(e) => setPosY(Math.round((Number(e.target.value) || 0) * CONTRACT_MM_TO_PX))}
                      className="w-full px-3 py-2 rounded-xl bg-[#0F263D] border border-white/25 text-white text-[14px] focus:outline-none focus:border-[#E7C768]"
                    />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-white/85 block">
                    Прозрачность: {Math.round(opacity * 100)}%
                  </span>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={Math.round(opacity * 100)}
                    onChange={(e) => setOpacity(Math.max(0.15, Math.min(1, Number(e.target.value) / 100)))}
                    className="w-full accent-[#E7C768]"
                  />
                </label>
                <div className="space-y-1">
                  <span className="text-white/85 block">Поворот: {rotation}°</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={rotation}
                      onChange={(e) => setRotation(Number(e.target.value))}
                      className="flex-1 accent-[#E7C768]"
                    />
                    <button
                      type="button"
                      onClick={() => setRotation(0)}
                      className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                    >
                      0°
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotation((r) => (r + 90 > 180 ? r - 270 : r + 90))}
                      className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                    >
                      +90°
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/20 shrink-0">
          <button
            type="button"
            onClick={() => {
              onDelete(payload.pos);
              onClose();
            }}
            className="px-4 py-2 rounded-xl border border-white/30 hover:border-[#E7C768] text-white text-[14px] font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 text-[#E7C768]" />
            <span>Удалить изображение</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-white/25 hover:border-white/50 text-white text-[14px] cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(payload.pos, {
                  ...payload.attrs,
                  width: `${Math.round(widthPx)}px`,
                  height: autoHeight ? "auto" : `${Math.round(heightPx)}px`,
                  lockAspect,
                  displayMode,
                  align: displayMode === "break-text" ? align : "inline",
                  posX,
                  posY,
                  opacity,
                  rotation,
                  marginMm,
                });
                onClose();
              }}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#E7C768] to-[#D99E41] text-[#132E47] font-bold text-[14px] flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Применить к документу</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
