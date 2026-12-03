import React, { useState } from "react";

interface TableGridPickerProps {
  onSelectSize: (rows: number, cols: number) => void;
}

export function TableGridPicker({ onSelectSize }: TableGridPickerProps) {
  const [hoverRow, setHoverRow] = useState(0);
  const [hoverCol, setHoverCol] = useState(0);

  return (
    <div className="p-2 space-y-2 select-none">
      <div className="flex items-center justify-between text-[14px] font-semibold text-[#F4EE8E]">
        <span>Размер таблицы</span>
        <span className="font-mono">
          {hoverRow > 0 && hoverCol > 0 ? `${hoverRow} × ${hoverCol}` : "Выберите сетку"}
        </span>
      </div>
      <div className="grid grid-cols-8 gap-1">
        {Array.from({ length: 8 }).map((_, rIdx) =>
          Array.from({ length: 8 }).map((__, cIdx) => {
            const r = rIdx + 1;
            const c = cIdx + 1;
            const active = r <= hoverRow && c <= hoverCol;
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onMouseEnter={() => {
                  setHoverRow(r);
                  setHoverCol(c);
                }}
                onClick={() => onSelectSize(r, c)}
                aria-label={`Таблица ${r} на ${c}`}
                className={`w-5 h-5 rounded border transition cursor-pointer ${
                  active ? "border-[#E7C768] bg-[#E7C768]/35" : "border-white/30 hover:border-white/60"
                }`}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
