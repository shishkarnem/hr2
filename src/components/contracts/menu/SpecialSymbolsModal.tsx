import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Sparkles, X } from "lucide-react";

interface SpecialSymbolsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertSymbol: (symbol: string) => void;
}

const SYMBOL_GROUPS: Array<{ title: string; items: Array<{ char: string; name: string }> }> = [
  {
    title: "Юридические и типографские знаки",
    items: [
      { char: "§", name: "Параграф" },
      { char: "№", name: "Номер" },
      { char: "«", name: "Левая ёлочка" },
      { char: "»", name: "Правая ёлочка" },
      { char: "—", name: "Длинное тире" },
      { char: "–", name: "Короткое тире" },
      { char: "©", name: "Копирайт" },
      { char: "®", name: "Товарный знак" },
      { char: "™", name: "Торговая марка" },
      { char: "•", name: "Маркер" },
      { char: "…", name: "Многоточие" },
      { char: "°", name: "Градус" },
    ],
  },
  {
    title: "Валюты и расчёты",
    items: [
      { char: "₽", name: "Рубль" },
      { char: "$", name: "Доллар" },
      { char: "€", name: "Евро" },
      { char: "‰", name: "Промилле" },
      { char: "±", name: "Плюс-минус" },
      { char: "≥", name: "Больше или равно" },
      { char: "≤", name: "Меньше или равно" },
      { char: "≠", name: "Не равно" },
      { char: "×", name: "Умножить" },
      { char: "÷", name: "Разделить" },
      { char: "½", name: "Половина" },
      { char: "¼", name: "Четверть" },
    ],
  },
  {
    title: "Пометки и указатели",
    items: [
      { char: "☑", name: "Отметка" },
      { char: "☐", name: "Пустой чекбокс" },
      { char: "★", name: "Звезда" },
      { char: "→", name: "Стрелка вправо" },
      { char: "←", name: "Стрелка влево" },
      { char: "↑", name: "Стрелка вверх" },
      { char: "↓", name: "Стрелка вниз" },
      { char: "⇒", name: "Двойная стрелка" },
    ],
  },
];

export default function SpecialSymbolsModal({
  isOpen,
  onClose,
  onInsertSymbol,
}: SpecialSymbolsModalProps) {
  const [recent, setRecent] = useState<string>("§");

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[2600] flex items-center justify-center p-4 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 sm:p-6 space-y-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/20">
          <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#E7C768]" />
            <span>Вставка специальных символов</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto custom-gold-scrollbar space-y-4 pr-1">
          {SYMBOL_GROUPS.map((grp) => (
            <div key={grp.title} className="space-y-2">
              <div className="text-[14px] font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent">
                {grp.title}
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {grp.items.map((item) => (
                  <button
                    key={item.char}
                    type="button"
                    title={item.name}
                    onClick={() => {
                      setRecent(item.char);
                      onInsertSymbol(item.char);
                    }}
                    className="p-2.5 rounded-xl bg-[#0F273D]/55 border border-white/25 hover:border-[#E7C768] flex flex-col items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <span className="text-xl font-bold text-[#F4EE8E]">{item.char}</span>
                    <span className="text-[14px] text-white/85 truncate max-w-full">{item.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/15 text-[14px]">
          <span className="text-white/85">Последний выбранный: {recent}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-white/30 hover:border-[#E7C768] text-white font-semibold cursor-pointer"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
