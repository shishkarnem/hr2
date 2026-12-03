import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

interface PortalDropdownProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  minWidth?: number;
  maxWidth?: number;
  align?: "left" | "right";
  children: React.ReactNode;
}

export function PortalDropdown({
  open,
  anchorEl,
  onClose,
  minWidth = 240,
  maxWidth = 360,
  align = "left",
  children,
}: PortalDropdownProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; maxHeight: number }>({
    top: 0,
    left: 0,
    maxHeight: 420,
  });

  useLayoutEffect(() => {
    if (!open || !anchorEl) return;
    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const panelW = panelElWidth(panelRef.current, minWidth);

      let left = align === "right" ? rect.right - panelW : rect.left;
      if (left + panelW > vw - 12) left = Math.max(12, vw - panelW - 12);
      if (left < 12) left = 12;

      const spaceBelow = vh - rect.bottom - 16;
      const spaceAbove = rect.top - 16;
      let top = rect.bottom + 6;
      let maxHeight = Math.min(460, Math.max(180, spaceBelow));

      if (spaceBelow < 220 && spaceAbove > spaceBelow) {
        const estH = Math.min(panelRef.current?.offsetHeight || 320, spaceAbove);
        top = Math.max(12, rect.top - estH - 6);
        maxHeight = Math.min(460, spaceAbove);
      }

      setCoords({ top, left, maxHeight });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, anchorEl, minWidth, align]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorEl && anchorEl.contains(target)) return;
      if (panelRef.current && panelRef.current.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, anchorEl, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={panelRef}
      style={{
        position: "fixed",
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        minWidth: `${minWidth}px`,
        maxWidth: `${maxWidth}px`,
        maxHeight: `${coords.maxHeight}px`,
        zIndex: 3500,
      }}
      className="overflow-y-auto custom-gold-scrollbar rounded-2xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/75 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.6)] text-white text-[14px]"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body
  );
}

function panelElWidth(el: HTMLDivElement | null, minW: number): number {
  if (!el) return minW;
  return Math.max(minW, el.offsetWidth || minW);
}

export interface LiquidSelectOption {
  value: string;
  label: string;
  subLabel?: string;
}

interface LiquidGlassSelectProps {
  value: string;
  options: LiquidSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  onChange: (value: string) => void;
  className?: string;
  minDropdownWidth?: number;
}

export function LiquidGlassSelect({
  value,
  options,
  placeholder = "Выбрать...",
  ariaLabel,
  onChange,
  className = "",
  minDropdownWidth = 220,
}: LiquidGlassSelectProps) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const selected = options.find((o) => o.value === value);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        className={`px-3 py-1.5 rounded-xl bg-[#0F273D]/55 border border-white/25 hover:border-[#E7C768]/80 text-white text-[14px] flex items-center justify-between gap-2 transition cursor-pointer ${className}`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDown className="w-4 h-4 text-[#E7C768] shrink-0" />
      </button>

      <PortalDropdown
        open={open}
        anchorEl={btnRef.current}
        onClose={() => setOpen(false)}
        minWidth={minDropdownWidth}
      >
        <div className="space-y-0.5">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-[14px] border transition cursor-pointer flex flex-col ${
                  active
                    ? "bg-white/15 border-[#E7C768] text-[#F4EE8E] font-semibold"
                    : "border-transparent text-white hover:bg-white/10 hover:border-white/30"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {opt.subLabel && <span className="text-[14px] text-white/80 truncate">{opt.subLabel}</span>}
              </button>
            );
          })}
        </div>
      </PortalDropdown>
    </>
  );
}
