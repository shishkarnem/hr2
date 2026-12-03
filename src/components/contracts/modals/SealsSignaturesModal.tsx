import React from "react";
import { createPortal } from "react-dom";
import { Braces, Image as ImageIcon, Layers, PenTool, Plus, Stamp, Trash2, X } from "lucide-react";
import { ContractSignatureAsset } from "@/lib/contracts/contractMacros";
import { CONTRACT_MM_TO_PX } from "@/lib/contracts/signatureCanvasUtils";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";

export type SealInsertDestination = "body" | "header" | "footer" | "canvas";

interface SealsSignaturesModalProps {
  isOpen: boolean;
  onClose: () => void;
  signatures: ContractSignatureAsset[];
  insertTarget: SealInsertDestination;
  onChangeInsertTarget: (target: SealInsertDestination) => void;
  imgWidthPx: number;
  onChangeImgWidthPx: (w: number) => void;
  onOpenPaint: (kind: "signature" | "seal") => void;
  onTriggerUploadDbImage: (kind: "logo" | "seal" | "signature") => void;
  onInsertAsset: (url: string, title: string, destination: SealInsertDestination, widthPx: number, heightPx?: number) => void;
  onInsertMediaMacro: (macroKey: string, widthMm: number, heightMm: number) => void;
  onBindToRequisite?: (sig: ContractSignatureAsset) => void;
  onDeleteSignature: (sigId: string) => void;
}

export default function SealsSignaturesModal({
  isOpen,
  onClose,
  signatures,
  insertTarget,
  onChangeInsertTarget,
  imgWidthPx,
  onChangeImgWidthPx,
  onOpenPaint,
  onTriggerUploadDbImage,
  onInsertAsset,
  onInsertMediaMacro,
  onBindToRequisite,
  onDeleteSignature,
}: SealsSignaturesModalProps) {
  const [uploadKind, setUploadKind] = React.useState<"logo" | "seal" | "signature">("logo");
  if (!isOpen || typeof document === "undefined") return null;

  const widthMm = Math.round(imgWidthPx / CONTRACT_MM_TO_PX);

  const destinations: Array<{ id: SealInsertDestination; label: string; hint: string }> = [
    { id: "body", label: "В текст (в курсор)", hint: "Вставляется в текст/таблицу с ручным изменением сторон" },
    { id: "canvas", label: "Поверх листа на Канву", hint: "Свободное наложение поверх текста и в PDF" },
    { id: "header", label: "Верхний колонтитул", hint: "Для логотипа компании вверху страниц" },
    { id: "footer", label: "Нижний колонтитул", hint: "Для подписи/логотипа внизу страниц" },
  ];

  const macroMediaCards = [
    {
      key: "company.seal_img",
      title: "Макрос: Печать компании",
      subtitle: "40×40 мм (из реквизитов)",
      wMm: 40,
      hMm: 40,
    },
    {
      key: "company.signature_img",
      title: "Макрос: Подпись руководителя",
      subtitle: "55×24 мм (из реквизитов)",
      wMm: 55,
      hMm: 24,
    },
    {
      key: "candidate.signature_img",
      title: "Макрос: Подпись кандидата",
      subtitle: "55×24 мм (подставится с экрана подписания)",
      wMm: 55,
      hMm: 24,
    },
    {
      key: "company.logo_img",
      title: "Макрос: Логотип компании",
      subtitle: "36×16 мм (из профиля)",
      wMm: 36,
      hMm: 16,
    },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[2500] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 sm:p-6 space-y-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Заголовок */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/20">
          <div>
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex flex-wrap items-center gap-2">
              <Stamp className="w-5 h-5 text-[#E7C768]" />
              <span>Печати, подписи руководителя, кандидата и брендинг (PNG)</span>
              <ContractHelpTrigger topicKey="seals.macrosSection" variant="section" />
            </h3>
            <p className="text-[14px] text-white/85">
              Создавайте маски подписей/печатей с ручной обрезкой краёв и размером в миллиметрах, либо вставляйте автоподставляемые макросы.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Быстрая вставка макросов подписей и печатей */}
        <div className="p-3.5 rounded-2xl bg-[#0F273D]/55 border border-[#E7C768]/50 space-y-2">
          <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-1.5">
            <Braces className="w-4 h-4 text-[#E7C768]" />
            <span>Вставить динамический макрос подписи / печати с точным размером на листе</span>
            <ContractHelpTrigger topicKey="seals.macrosSection" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {macroMediaCards.map((mc) => (
              <button
                key={mc.key}
                type="button"
                onClick={() => {
                  onInsertMediaMacro(mc.key, mc.wMm, mc.hMm);
                  onClose();
                }}
                className="text-left p-2.5 rounded-xl bg-[#132E47]/75 border border-white/25 hover:border-[#E7C768] transition cursor-pointer space-y-0.5"
              >
                <div className="text-[14px] font-bold text-[#F4EE8E]">{mc.title}</div>
                <div className="text-[14px] text-white/80">{mc.subtitle}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Настройка зоны и размера вставки */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-[#0F273D]/55 border border-white/20">
          <div className="lg:col-span-2 space-y-2">
            <div className="text-[14px] font-semibold text-[#F4EE8E] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#E7C768]" />
              <span>Куда вставить готовый PNG из библиотеки</span>
              <ContractHelpTrigger topicKey="seals.targetSection" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {destinations.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onChangeInsertTarget(d.id)}
                  className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                    insertTarget === d.id
                      ? "bg-white/15 border-[#E7C768] text-[#F4EE8E]"
                      : "bg-[#132E47]/65 border-white/20 text-white hover:border-white/45"
                  }`}
                >
                  <div className="text-[14px] font-bold">{d.label}</div>
                  <div className="text-[14px] text-white/80">{d.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 flex flex-col justify-between p-3 rounded-xl bg-[#132E47]/65 border border-white/15">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[14px]">
                <span className="font-semibold flex items-center gap-1.5">
                  <span>Ширина на А4</span>
                  <ContractHelpTrigger topicKey="seals.widthSection" />
                </span>
                <span className="font-mono text-[#F4EE8E]">{widthMm} мм ({imgWidthPx} px)</span>
              </div>
              <input
                type="range"
                min={60}
                max={340}
                value={imgWidthPx}
                onChange={(e) => onChangeImgWidthPx(Number(e.target.value))}
                className="w-full accent-[#E7C768]"
              />
              <div className="flex flex-wrap gap-1.5">
                {[38, 40, 42, 55].map((mm) => (
                  <button
                    key={mm}
                    type="button"
                    onClick={() => onChangeImgWidthPx(Math.round(mm * CONTRACT_MM_TO_PX))}
                    className="px-2 py-0.5 rounded-lg border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                  >
                    {mm} мм
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPaint("signature");
                }}
                className="w-full px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <PenTool className="w-4 h-4" />
                <span>Нарисовать / обрезать подпись</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPaint("seal");
                }}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E7C768]/70 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Stamp className="w-4 h-4" />
                <span>Печать: скан + обрезка + мм</span>
              </button>
              <div className="grid grid-cols-3 gap-1 pt-1">
                {(
                  [
                    ["logo", "Лого"],
                    ["seal", "Печать"],
                    ["signature", "Подпись"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setUploadKind(k)}
                    className={`py-1 rounded-lg border text-[13px] cursor-pointer ${
                      uploadKind === k
                        ? "border-[#E7C768] text-[#F4EE8E] bg-white/10"
                        : "border-white/20 text-white/80"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTriggerUploadDbImage(uploadKind);
                }}
                className="w-full px-3.5 py-2 rounded-xl border border-white/25 text-white text-[14px] font-semibold hover:border-[#E7C768] flex items-center justify-center gap-2 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-[#E7C768]" />
                <span>Загрузить файл в БД</span>
              </button>
            </div>
          </div>
        </div>

        {/* Галерея сохранённых печатей, подписей и логотипов */}
        <div className="flex-1 overflow-y-auto custom-gold-scrollbar pr-1">
          {signatures.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#0F273D]/55 border border-white/20 text-center text-[14px] text-white/85">
              Библиотека компании пока пуста. Нарисуйте подпись или загрузите скан печати с прозрачным фоном и настройкой размера в миллиметрах.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {signatures.map((sig) => (
                <div
                  key={sig.id}
                  className="p-3 rounded-2xl bg-[#0F273D]/55 border border-white/20 hover:border-[#E7C768]/80 transition flex flex-col justify-between gap-2.5"
                >
                  <div className="h-24 rounded-xl bg-white flex items-center justify-center p-2 overflow-hidden">
                    <img
                      src={sig.image_url}
                      alt={sig.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[14px] font-bold text-white truncate">{sig.title}</div>
                        <div className="text-[14px] text-[#E7C768]">
                          {sig.kind === "seal" ? "Печать" : sig.kind === "logo" ? "Брендинг / Лого" : "Подпись"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSignature(sig.id)}
                        className="p-2 rounded-xl border border-white/20 text-white/80 hover:border-[#E7C768] cursor-pointer shrink-0"
                        title="Удалить из библиотеки"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onInsertAsset(sig.image_url, sig.title, insertTarget, imgWidthPx);
                          onClose();
                        }}
                        className="flex-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Вставить</span>
                      </button>
                      {onBindToRequisite && (
                        <button
                          type="button"
                          onClick={() => onBindToRequisite(sig)}
                          className="px-2.5 py-1.5 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] cursor-pointer"
                          title="Назначить для макросов текущих реквизитов"
                        >
                          В макрос
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
