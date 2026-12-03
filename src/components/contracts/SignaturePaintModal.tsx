import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Crop,
  Eraser,
  Link2,
  Loader2,
  PenTool,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { FileUploadService } from "@/services/FileUploadService";
import {
  CropRectPct,
  FULL_CROP_RECT,
  SEAL_SIZE_PRESETS_MM,
  SIGNATURE_SIZE_PRESETS_MM,
  cropAndPrepareExportCanvas,
  mmToPx,
  renderScanToCanvas,
} from "@/lib/contracts/signatureCanvasUtils";
import { ContractHelpTrigger } from "./menu/ContractHelpModal";

export interface SavedSignaturePayload {
  url: string;
  original_url: string;
  title: string;
  kind: "signature" | "seal";
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
}

interface SignaturePaintModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  defaultAssetTitle?: string;
  kind?: "signature" | "seal";
  ownerId?: string;
  onSaved: (result: SavedSignaturePayload) => void;
}

const INK_COLORS = [
  { id: "blue", label: "Синие чернила", hex: "#1B3B82" },
  { id: "navy", label: "Тёмно-синие", hex: "#0F2557" },
  { id: "black", label: "Чёрные", hex: "#111827" },
];

const PEN_WIDTHS = [2, 3, 4, 6];

interface StrokePoint {
  x: number;
  y: number;
}

interface StrokeRecord {
  points: StrokePoint[];
  color: string;
  width: number;
  isEraser: boolean;
}

type CropHandle = "n" | "s" | "w" | "e" | "nw" | "ne" | "sw" | "se";

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export default function SignaturePaintModal({
  isOpen,
  onClose,
  title = "Графическая подпись и печать (альфа-PNG)",
  defaultAssetTitle,
  kind = "signature",
  ownerId,
  onSaved,
}: SignaturePaintModalProps) {
  const [mode, setMode] = useState<"draw" | "upload">(kind === "seal" ? "upload" : "draw");
  const [assetTitle, setAssetTitle] = useState(
    defaultAssetTitle || (kind === "seal" ? "Печать организации" : "Подпись")
  );
  const [inkColor, setInkColor] = useState(INK_COLORS[0].hex);
  const [penWidth, setPenWidth] = useState(3);
  const [isEraser, setIsEraser] = useState(false);
  const [strokes, setStrokes] = useState<StrokeRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Режим загрузки скана
  const [uploadedImg, setUploadedImg] = useState<HTMLImageElement | null>(null);
  const [bgThreshold, setBgThreshold] = useState<number>(215);
  const [removeWhiteBg, setRemoveWhiteBg] = useState<boolean>(true);
  const [boostBlueInk, setBoostBlueInk] = useState<boolean>(kind === "seal");
  const [rotationDeg, setRotationDeg] = useState<number>(0);

  // Ручная обрезка 4 сторон (в процентах 0..100) + авто-обрезка прозрачности
  const [cropMode, setCropMode] = useState<boolean>(kind === "seal");
  const [cropRect, setCropRect] = useState<CropRectPct>(FULL_CROP_RECT);
  const [autoTrimEdges, setAutoTrimEdges] = useState<boolean>(true);

  // Физическая калибровка размеров на листе A4 (в миллиметрах)
  const [widthMm, setWidthMm] = useState<number>(kind === "seal" ? 40 : 55);
  const [heightMm, setHeightMm] = useState<number>(kind === "seal" ? 40 : 24);
  const [lockAspect, setLockAspect] = useState<boolean>(kind === "seal");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const currentStrokeRef = useRef<StrokeRecord | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setAssetTitle(defaultAssetTitle || (kind === "seal" ? "Печать организации" : "Подпись"));
    setMode(kind === "seal" ? "upload" : "draw");
    setCropRect(FULL_CROP_RECT);
    setCropMode(kind === "seal");
    setRotationDeg(0);
    setBoostBlueInk(kind === "seal");
    setWidthMm(kind === "seal" ? 40 : 55);
    setHeightMm(kind === "seal" ? 40 : 24);
    setLockAspect(kind === "seal");
  }, [isOpen, defaultAssetTitle, kind]);

  const redrawStrokes = useCallback((list: StrokeRecord[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const stroke of list) {
      if (stroke.points.length === 0) continue;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = stroke.width * 2;
      if (stroke.isEraser) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = stroke.color;
      }

      ctx.beginPath();
      if (stroke.points.length === 1) {
        ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.width, 0, Math.PI * 2);
        ctx.fillStyle = stroke.isEraser ? "rgba(0,0,0,1)" : stroke.color;
        if (stroke.isEraser) ctx.globalCompositeOperation = "destination-out";
        ctx.fill();
      } else {
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length - 1; i++) {
          const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
          const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
          ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
        }
        const last = stroke.points[stroke.points.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, []);

  useEffect(() => {
    if (isOpen && mode === "draw") {
      redrawStrokes(strokes);
    }
  }, [isOpen, mode, strokes, redrawStrokes]);

  useEffect(() => {
    if (!isOpen || mode !== "upload" || !uploadedImg) return;
    const c = uploadCanvasRef.current;
    if (!c) return;
    renderScanToCanvas(uploadedImg, c, {
      removeWhiteBg,
      bgThreshold,
      boostBlueInk,
      rotationDeg,
    });
  }, [isOpen, mode, uploadedImg, bgThreshold, removeWhiteBg, boostBlueInk, rotationDeg]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (cropMode) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPointerPos(e);
    const nextStroke: StrokeRecord = {
      points: [pt],
      color: inkColor,
      width: isEraser ? Math.max(6, penWidth * 2) : penWidth,
      isEraser,
    };
    currentStrokeRef.current = nextStroke;
    redrawStrokes([...strokes, nextStroke]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (cropMode || !drawingRef.current || !currentStrokeRef.current) return;
    e.preventDefault();
    const pt = getPointerPos(e);
    currentStrokeRef.current.points.push(pt);
    redrawStrokes([...strokes, currentStrokeRef.current]);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (currentStrokeRef.current) {
      const committed = currentStrokeRef.current;
      currentStrokeRef.current = null;
      setStrokes((prev) => [...prev, committed]);
    }
  };

  const startCropDrag = (handle: CropHandle, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const container = cropStageRef.current;
    if (!container) return;
    const startRect = { ...cropRect };
    const startX = e.clientX;
    const startY = e.clientY;
    const bounds = container.getBoundingClientRect();

    const onMove = (ev: MouseEvent) => {
      const dxPct = ((ev.clientX - startX) / Math.max(1, bounds.width)) * 100;
      const dyPct = ((ev.clientY - startY) / Math.max(1, bounds.height)) * 100;
      let { left, top, right, bottom } = startRect;
      const minGap = 8;

      if (handle.includes("w")) left = clamp(startRect.left + dxPct, 0, startRect.right - minGap);
      if (handle.includes("e")) right = clamp(startRect.right + dxPct, startRect.left + minGap, 100);
      if (handle.includes("n")) top = clamp(startRect.top + dyPct, 0, startRect.bottom - minGap);
      if (handle.includes("s")) bottom = clamp(startRect.bottom + dyPct, startRect.top + minGap, 100);

      setCropRect({
        left: Math.round(left * 10) / 10,
        top: Math.round(top * 10) / 10,
        right: Math.round(right * 10) / 10,
        bottom: Math.round(bottom * 10) / 10,
      });
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleUploadFileSelect = (file: File | null) => {
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setUploadedImg(img);
        setCropRect(FULL_CROP_RECT);
        setCropMode(true);
      };
      img.onerror = () => setError("Не удалось прочитать выбранное изображение");
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  };

  const handleWidthMmChange = (nextW: number) => {
    const cleanW = clamp(nextW || 10, 10, 180);
    if (lockAspect && widthMm > 0) {
      const ratio = heightMm / widthMm;
      setHeightMm(Math.max(8, Math.round(cleanW * ratio)));
    }
    setWidthMm(cleanW);
  };

  const handleHeightMmChange = (nextH: number) => {
    const cleanH = clamp(nextH || 8, 8, 160);
    if (lockAspect && heightMm > 0) {
      const ratio = widthMm / heightMm;
      setWidthMm(Math.max(10, Math.round(cleanH * ratio)));
    }
    setHeightMm(cleanH);
  };

  const handleSavePng = async () => {
    setError(null);
    const sourceCanvas = mode === "draw" ? canvasRef.current : uploadCanvasRef.current;
    if (!sourceCanvas) return;

    if (mode === "draw" && strokes.length === 0) {
      setError("Нарисуйте подпись на области ниже или загрузите скан печати/подписи.");
      return;
    }
    if (mode === "upload" && !uploadedImg) {
      setError("Выберите файл печати или подписи.");
      return;
    }

    setSaving(true);
    try {
      const prepared = cropAndPrepareExportCanvas(sourceCanvas, cropRect, autoTrimEdges);
      const blob = await new Promise<Blob | null>((resolve) =>
        prepared.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob) throw new Error("Не удалось сформировать PNG");

      const safeName = `${kind === "seal" ? "seal" : "signature"}_${Date.now()}.png`;
      const uploaded = await FileUploadService.uploadFromBlob(blob, safeName, {
        custom_name: assetTitle.trim() || safeName,
        owner_id: ownerId,
        description: kind === "seal" ? "Печать компании (альфа-PNG)" : "Графическая подпись (альфа-PNG)",
      });

      const finalUrl = uploaded.original_url || uploaded.url;
      onSaved({
        url: finalUrl,
        original_url: finalUrl,
        title: assetTitle.trim() || (kind === "seal" ? "Печать компании" : "Подпись"),
        kind,
        widthMm,
        heightMm,
        widthPx: mmToPx(widthMm),
        heightPx: mmToPx(heightMm),
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || "Ошибка сохранения PNG");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || typeof document === "undefined") return null;

  const sizePresets = kind === "seal" ? SEAL_SIZE_PRESETS_MM : SIGNATURE_SIZE_PRESETS_MM;

  const renderCropOverlay = () => {
    if (!cropMode) return null;
    return (
      <div className="absolute inset-0 z-20 pointer-events-none select-none">
        {/* Затемнение обрезанных краёв только внутри рамки предпросмотра кадра */}
        <div
          style={{
            left: `${cropRect.left}%`,
            top: `${cropRect.top}%`,
            width: `${cropRect.right - cropRect.left}%`,
            height: `${cropRect.bottom - cropRect.top}%`,
            boxShadow: "0 0 0 9999px rgba(11, 30, 48, 0.42)",
          }}
          className="absolute border-2 border-[#E7C768] pointer-events-none"
        >
          {/* 4 угловые ручки */}
          {(
            [
              ["nw", "-top-2 -left-2 cursor-nwse-resize"],
              ["ne", "-top-2 -right-2 cursor-nesw-resize"],
              ["sw", "-bottom-2 -left-2 cursor-nesw-resize"],
              ["se", "-bottom-2 -right-2 cursor-nwse-resize"],
            ] as const
          ).map(([h, posCls]) => (
            <div
              key={h}
              onMouseDown={(e) => startCropDrag(h, e)}
              className={`pointer-events-auto absolute w-4 h-4 rounded-sm bg-[#F4EE8E] border-2 border-[#132E47] shadow ${posCls}`}
            />
          ))}
          {/* 4 боковые ручки сторон */}
          <div
            onMouseDown={(e) => startCropDrag("n", e)}
            title="Обрезать верхний край"
            className="pointer-events-auto absolute -top-1.5 left-1/2 -translate-x-1/2 w-8 h-3 rounded-full bg-[#E7C768] border border-[#132E47] cursor-ns-resize"
          />
          <div
            onMouseDown={(e) => startCropDrag("s", e)}
            title="Обрезать нижний край"
            className="pointer-events-auto absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-8 h-3 rounded-full bg-[#E7C768] border border-[#132E47] cursor-ns-resize"
          />
          <div
            onMouseDown={(e) => startCropDrag("w", e)}
            title="Обрезать левый край"
            className="pointer-events-auto absolute top-1/2 -left-1.5 -translate-y-1/2 w-3 h-8 rounded-full bg-[#E7C768] border border-[#132E47] cursor-ew-resize"
          />
          <div
            onMouseDown={(e) => startCropDrag("e", e)}
            title="Обрезать правый край"
            className="pointer-events-auto absolute top-1/2 -right-1.5 -translate-y-1/2 w-3 h-8 rounded-full bg-[#E7C768] border border-[#132E47] cursor-ew-resize"
          />
        </div>
      </div>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[2700] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 max-h-[94vh] overflow-y-auto custom-gold-scrollbar text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/15">
          <div className="space-y-1">
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex flex-wrap items-center gap-2">
              <PenTool className="w-5 h-5 text-[#E7C768]" />
              <span>{title}</span>
              <ContractHelpTrigger topicKey="paint.mode" variant="section" />
            </h3>
            <p className="text-[14px] text-white/85">
              Настройте маску альфа-прозрачности, обрежьте лишние поля с 4 сторон и задайте точный размер для листа А4 (в миллиметрах).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] transition cursor-pointer shrink-0"
            aria-label="Закрыть окно подписи"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[14px] font-semibold text-white flex items-center gap-1.5">
              <span>Название в библиотеке</span>
              <ContractHelpTrigger topicKey="paint.title" />
            </label>
            <input
              type="text"
              value={assetTitle}
              onChange={(e) => setAssetTitle(e.target.value)}
              placeholder="Например: Печать ООО (синяя)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E2439]/75 border border-white/25 focus:border-[#E7C768] outline-none text-[14px] text-white placeholder:text-white/55"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[14px] font-semibold text-white flex items-center gap-1.5">
              <span>Способ подготовки</span>
              <ContractHelpTrigger topicKey="paint.mode" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("draw")}
                className={`px-3 py-2.5 rounded-xl text-[14px] font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  mode === "draw"
                    ? "border-[#E7C768] bg-[#E7C768]/15 text-[#F4EE8E]"
                    : "border-white/20 bg-[#0F273D]/55 text-white/90 hover:border-white/45"
                }`}
              >
                <PenTool className="w-4 h-4 text-[#E7C768]" />
                <span>Нарисовать пером</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("upload")}
                className={`px-3 py-2.5 rounded-xl text-[14px] font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  mode === "upload"
                    ? "border-[#E7C768] bg-[#E7C768]/15 text-[#F4EE8E]"
                    : "border-white/20 bg-[#0F273D]/55 text-white/90 hover:border-white/45"
                }`}
              >
                <Upload className="w-4 h-4 text-[#E7C768]" />
                <span>Скан печати / подписи</span>
              </button>
            </div>
          </div>
        </div>

        {/* Область рисования ИЛИ загрузки скана с 4-сторонней обрезкой */}
        {mode === "draw" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[#0F273D]/55 border border-white/20">
              <div className="flex flex-wrap items-center gap-1.5">
                {INK_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setIsEraser(false);
                      setCropMode(false);
                      setInkColor(c.hex);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[14px] font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                      !isEraser && !cropMode && inkColor === c.hex
                        ? "border-[#E7C768] text-[#F4EE8E]"
                        : "border-white/20 text-white/90 hover:border-white/40"
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/50 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {PEN_WIDTHS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      setIsEraser(false);
                      setCropMode(false);
                      setPenWidth(w);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[14px] font-semibold border cursor-pointer ${
                      !isEraser && !cropMode && penWidth === w
                        ? "border-[#E7C768] text-[#F4EE8E]"
                        : "border-white/20 text-white/90"
                    }`}
                  >
                    {w}px
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setCropMode(false);
                    setIsEraser((v) => !v);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[14px] font-semibold border flex items-center gap-1 cursor-pointer ${
                    isEraser && !cropMode ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20 text-white"
                  }`}
                >
                  <Eraser className="w-4 h-4 text-[#E7C768]" />
                  <span>Ластик</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCropMode((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-xl text-[14px] font-semibold border flex items-center gap-1 cursor-pointer ${
                    cropMode ? "border-[#E7C768] bg-[#E7C768]/20 text-[#F4EE8E]" : "border-white/20 text-white"
                  }`}
                >
                  <Crop className="w-4 h-4 text-[#E7C768]" />
                  <span>Рамка обрезки</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                  disabled={strokes.length === 0}
                  className="px-2.5 py-1.5 rounded-xl text-[14px] border border-white/20 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-4 h-4 text-[#E7C768]" />
                  <span>Отменить</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStrokes([]);
                    setCropRect(FULL_CROP_RECT);
                  }}
                  disabled={strokes.length === 0}
                  className="px-2.5 py-1.5 rounded-xl text-[14px] border border-white/20 disabled:opacity-40 cursor-pointer"
                  title="Очистить холст"
                >
                  <Trash2 className="w-4 h-4 text-[#E7C768]" />
                </button>
              </div>
            </div>

            <div
              ref={cropStageRef}
              className="rounded-2xl border-2 border-[#E7C768]/70 overflow-hidden bg-white shadow-inner relative"
            >
              <div className="absolute inset-x-6 bottom-10 border-b border-dashed border-slate-300 pointer-events-none" />
              <div className="absolute right-4 bottom-2.5 text-[14px] text-slate-400 pointer-events-none select-none">
                {cropMode ? "Потяните жёлтые ручки для обрезки 4 сторон" : "Распишитесь мышкой или пальцем"}
              </div>
              <canvas
                ref={canvasRef}
                width={960}
                height={360}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`w-full h-[220px] sm:h-[245px] touch-none block ${cropMode ? "cursor-default" : "cursor-crosshair"}`}
              />
              {renderCropOverlay()}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-[#0F273D]/55 border border-dashed border-[#E7C768]/60 hover:border-[#E7C768] transition cursor-pointer text-center">
              <Upload className="w-6 h-6 text-[#E7C768]" />
              <span className="text-[14px] font-semibold text-white">
                {uploadedImg
                  ? "Выбрать другое изображение печати или подписи (PNG / JPG / WEBP)"
                  : "Выберите фото или скан печати / подписи (PNG, JPG, WEBP)"}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleUploadFileSelect(e.target.files?.[0] || null)}
              />
            </label>

            {uploadedImg && (
              <div className="space-y-3 p-4 rounded-2xl bg-[#0F273D]/55 border border-white/20">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-[14px] font-semibold text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeWhiteBg}
                      onChange={(e) => setRemoveWhiteBg(e.target.checked)}
                      className="w-4 h-4 accent-[#E7C768]"
                    />
                    <Sparkles className="w-4 h-4 text-[#E7C768]" />
                    <span>Вырезать белый фон (альфа-маска)</span>
                  </label>

                  <label className="flex items-center gap-2 text-[14px] font-semibold text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={boostBlueInk}
                      onChange={(e) => setBoostBlueInk(e.target.checked)}
                      className="w-4 h-4 accent-[#E7C768]"
                    />
                    <span>Усилить чернила печати</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setCropMode((v) => !v)}
                    className={`px-3 py-1 rounded-xl border text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                      cropMode ? "border-[#E7C768] bg-[#E7C768]/20 text-[#F4EE8E]" : "border-white/25 text-white"
                    }`}
                  >
                    <Crop className="w-4 h-4 text-[#E7C768]" />
                    <span>Обрезка 4 сторон</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[14px]">
                  {removeWhiteBg && (
                    <label className="flex items-center gap-2.5">
                      <span className="shrink-0 flex items-center gap-1">
                        <span>Порог фона ({bgThreshold}):</span>
                        <ContractHelpTrigger topicKey="paint.bgThreshold" />
                      </span>
                      <input
                        type="range"
                        min={150}
                        max={248}
                        value={bgThreshold}
                        onChange={(e) => setBgThreshold(Number(e.target.value))}
                        className="flex-1 accent-[#E7C768]"
                      />
                    </label>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1">
                      <span>Поворот ({rotationDeg}°):</span>
                      <ContractHelpTrigger topicKey="paint.rotation" />
                    </span>
                    <button
                      type="button"
                      onClick={() => setRotationDeg((d) => d - 90)}
                      className="px-2 py-1 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> −90°
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotationDeg((d) => d + 90)}
                      className="px-2 py-1 rounded-lg border border-white/25 hover:border-[#E7C768] cursor-pointer flex items-center gap-1"
                    >
                      <RotateCw className="w-3.5 h-3.5" /> +90°
                    </button>
                    <input
                      type="range"
                      min={-15}
                      max={15}
                      step={0.5}
                      value={rotationDeg >= -15 && rotationDeg <= 15 ? rotationDeg : 0}
                      onChange={(e) => setRotationDeg(Number(e.target.value))}
                      className="w-24 accent-[#E7C768]"
                      title="Точное выравнивание наклона"
                    />
                  </div>
                </div>

                <div
                  className="rounded-xl border border-white/25 p-3 flex items-center justify-center min-h-[210px] max-h-[280px] overflow-hidden"
                  style={{
                    backgroundImage:
                      "linear-gradient(45deg, rgba(255,255,255,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.12) 75%)",
                    backgroundSize: "18px 18px",
                    backgroundPosition: "0 0, 0 9px, 9px -9px, -9px 0",
                  }}
                >
                  <div ref={cropStageRef} className="relative inline-block max-w-full max-h-[250px]">
                    <canvas ref={uploadCanvasRef} className="max-h-[245px] max-w-full object-contain block" />
                    {renderCropOverlay()}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Точная настройка обрезки и физических миллиметров для листа А4 */}
        <div className="p-4 rounded-2xl bg-[#0F273D]/55 border border-white/20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-1.5">
              <span>Калибровка обрезки и физического размера на листе А4</span>
              <ContractHelpTrigger topicKey="paint.cropAndSize" />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[14px]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTrimEdges}
                  onChange={(e) => setAutoTrimEdges(e.target.checked)}
                  className="w-4 h-4 accent-[#E7C768]"
                />
                <span>Авто-обрезка прозрачных полей</span>
              </label>
              <button
                type="button"
                onClick={() => setCropRect(FULL_CROP_RECT)}
                className="px-2.5 py-1 rounded-lg border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
              >
                Сбросить рамку обрезки
              </button>
            </div>
          </div>

          {/* Ручные слайдеры 4 сторон обрезки */}
          {cropMode && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[14px]">
              <label className="space-y-0.5">
                <span>Слева: {cropRect.left}%</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, cropRect.right - 8)}
                  value={cropRect.left}
                  onChange={(e) => setCropRect((r) => ({ ...r, left: Number(e.target.value) }))}
                  className="w-full accent-[#E7C768]"
                />
              </label>
              <label className="space-y-0.5">
                <span>Справа: {cropRect.right}%</span>
                <input
                  type="range"
                  min={Math.min(100, cropRect.left + 8)}
                  max={100}
                  value={cropRect.right}
                  onChange={(e) => setCropRect((r) => ({ ...r, right: Number(e.target.value) }))}
                  className="w-full accent-[#E7C768]"
                />
              </label>
              <label className="space-y-0.5">
                <span>Сверху: {cropRect.top}%</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, cropRect.bottom - 8)}
                  value={cropRect.top}
                  onChange={(e) => setCropRect((r) => ({ ...r, top: Number(e.target.value) }))}
                  className="w-full accent-[#E7C768]"
                />
              </label>
              <label className="space-y-0.5">
                <span>Снизу: {cropRect.bottom}%</span>
                <input
                  type="range"
                  min={Math.min(100, cropRect.top + 8)}
                  max={100}
                  value={cropRect.bottom}
                  onChange={(e) => setCropRect((r) => ({ ...r, bottom: Number(e.target.value) }))}
                  className="w-full accent-[#E7C768]"
                />
              </label>
            </div>
          )}

          {/* Пресеты мм и ручной ввод ширины/высоты в мм */}
          <div className="flex flex-wrap items-center gap-2">
            {sizePresets.map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => {
                  setWidthMm(pr.widthMm);
                  setHeightMm(pr.heightMm);
                }}
                className={`px-3 py-1 rounded-xl border text-[14px] cursor-pointer ${
                  widthMm === pr.widthMm && heightMm === pr.heightMm
                    ? "border-[#E7C768] bg-[#E7C768]/15 text-[#F4EE8E] font-semibold"
                    : "border-white/25 text-white hover:border-[#E7C768]/60"
                }`}
              >
                {pr.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[14px]">
            <label className="flex items-center gap-2">
              <span>Ширина (мм):</span>
              <input
                type="number"
                min={10}
                max={180}
                value={widthMm}
                onChange={(e) => handleWidthMmChange(Number(e.target.value))}
                className="w-20 px-2.5 py-1.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white outline-none focus:border-[#E7C768]"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Высота (мм):</span>
              <input
                type="number"
                min={8}
                max={160}
                value={heightMm}
                onChange={(e) => handleHeightMmChange(Number(e.target.value))}
                className="w-20 px-2.5 py-1.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white outline-none focus:border-[#E7C768]"
              />
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={lockAspect}
                onChange={(e) => setLockAspect(e.target.checked)}
                className="w-4 h-4 accent-[#E7C768]"
              />
              <Link2 className="w-4 h-4 text-[#E7C768]" />
              <span>Сохранять пропорции</span>
            </label>
            <span className="text-[#F4EE8E]">
              На листе А4: {widthMm} × {heightMm} мм ({mmToPx(widthMm)} × {mmToPx(heightMm)} px)
            </span>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl border border-[#E7C768] text-[14px] text-[#F4EE8E]">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-white/15">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-white/25 text-[14px] font-semibold text-white hover:border-[#E7C768] transition cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleSavePng}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] border border-[#E7C768] text-[14px] font-bold flex items-center gap-2 hover:brightness-105 disabled:opacity-50 transition cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? "Сохраняем PNG в БД..." : "Сохранить и вставить в договор"}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
