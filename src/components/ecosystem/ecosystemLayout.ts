export type EcosystemLayoutMode = "flex_wrap" | "grid";
export type EcosystemAlignment =
  | "left"
  | "center"
  | "right"
  | "space_between"
  | "space_around"
  | "space_evenly";
export type EcosystemButtonWidthMode = "auto" | "equal" | "fill";

export interface EcosystemFooterLayout {
  mode: EcosystemLayoutMode;
  alignment: EcosystemAlignment;
  columnsDesktop: number;
  columnsMobile: number;
  buttonWidth: EcosystemButtonWidthMode;
  gapPx: number;
  blockTitle: string;
}

export interface EcosystemProductButton {
  id: string;
  title: string;
  url: string;
  is_support: boolean;
  is_active: boolean;
  sort_order: number;
}

export const DEFAULT_ECOSYSTEM_LAYOUT: EcosystemFooterLayout = {
  mode: "flex_wrap",
  alignment: "center",
  columnsDesktop: 4,
  columnsMobile: 2,
  buttonWidth: "equal",
  gapPx: 12,
  blockTitle: "Продукты экосистемы",
};

export const DEFAULT_ECOSYSTEM_PRODUCTS: EcosystemProductButton[] = [
  { id: "eco-rent-rop", title: "Аренда РОПа", url: "https://rent-rop.com", is_support: false, is_active: true, sort_order: 0 },
  { id: "eco-iismm", title: "ИИSMM", url: "https://iismm.ru/", is_support: false, is_active: true, sort_order: 1 },
  { id: "eco-iirevisor", title: "ИИ-Ревизор", url: "https://ii-rr.ru/", is_support: false, is_active: true, sort_order: 2 },
  { id: "eco-qaiz", title: "ИИ-Викторины", url: "https://qaiz.ru/", is_support: false, is_active: true, sort_order: 3 },
  { id: "eco-aihim", title: "АлхимИИ", url: "https://aihim.ru/", is_support: false, is_active: true, sort_order: 4 },
  { id: "eco-savai", title: "ИИ-Разработка", url: "https://sav-ai.ru/", is_support: false, is_active: true, sort_order: 5 },
  { id: "eco-tg-channel", title: "Канал про ИИ", url: "https://t.me/SAV_AI", is_support: false, is_active: true, sort_order: 6 },
  { id: "eco-ai-rop", title: "AI РОП", url: "https://rent-rop.com/ii-dlya-otdela-prodazh/", is_support: false, is_active: true, sort_order: 7 },
  { id: "eco-support-chat", title: "Чат техподдержки", url: "https://t.me/+Qr9hu55w7tEwNjZi", is_support: true, is_active: true, sort_order: 8 },
];

export interface EcosystemLayoutPreset {
  id: string;
  label: string;
  hint: string;
  patch: Partial<EcosystemFooterLayout>;
}

export const ECOSYSTEM_LAYOUT_PRESETS: EcosystemLayoutPreset[] = [
  {
    id: "center_equal",
    label: "По центру ровно",
    hint: "Одинаковая ширина и центрирование строк",
    patch: { mode: "flex_wrap", alignment: "center", buttonWidth: "equal", gapPx: 12 },
  },
  {
    id: "fill_even",
    label: "Во всю ширину равномерно",
    hint: "Кнопки заполняют всю ширину каждой строки",
    patch: { mode: "flex_wrap", alignment: "center", buttonWidth: "fill", gapPx: 12 },
  },
  {
    id: "space_between",
    label: "По краям равномерно",
    hint: "Равномерное распределение от левого до правого края",
    patch: { mode: "flex_wrap", alignment: "space_between", buttonWidth: "auto", gapPx: 12 },
  },
  {
    id: "space_evenly",
    label: "Равные интервалы",
    hint: "Одинаковые отступы вокруг и между кнопками",
    patch: { mode: "flex_wrap", alignment: "space_evenly", buttonWidth: "auto", gapPx: 12 },
  },
  {
    id: "left_auto",
    label: "По левому краю",
    hint: "Выравнивание по левому краю",
    patch: { mode: "flex_wrap", alignment: "left", buttonWidth: "auto", gapPx: 10 },
  },
  {
    id: "right_auto",
    label: "По правому краю",
    hint: "Выравнивание по правому краю",
    patch: { mode: "flex_wrap", alignment: "right", buttonWidth: "auto", gapPx: 10 },
  },
  {
    id: "grid_4",
    label: "Сетка 4 колонки",
    hint: "Фиксированная сетка 4 на ПК / 2 на мобильном",
    patch: { mode: "grid", alignment: "center", columnsDesktop: 4, columnsMobile: 2, buttonWidth: "fill", gapPx: 12 },
  },
  {
    id: "grid_3",
    label: "Сетка 3 колонки",
    hint: "Фиксированная сетка 3 на ПК / 2 на мобильном",
    patch: { mode: "grid", alignment: "center", columnsDesktop: 3, columnsMobile: 2, buttonWidth: "fill", gapPx: 12 },
  },
];

export function sanitizeSafeHref(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "#";
  if (/^(javascript|data|vbscript|file):/i.test(s)) return "#";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}

function getGapClass(gapPx: number): string {
  if (gapPx <= 8) return "gap-2";
  if (gapPx <= 10) return "gap-2.5";
  if (gapPx <= 12) return "gap-3";
  return "gap-4";
}

export function getEcosystemContainerClass(
  layout: EcosystemFooterLayout,
  forceViewport: "responsive" | "mobile" = "responsive"
): string {
  const gapClass = getGapClass(layout.gapPx);

  if (layout.mode === "grid") {
    const mobileCol = layout.columnsMobile === 1 ? "grid-cols-1" : "grid-cols-2";
    const deskColsMap: Record<number, string> = {
      2: "sm:grid-cols-2 lg:grid-cols-2",
      3: "sm:grid-cols-2 lg:grid-cols-3",
      4: "sm:grid-cols-2 lg:grid-cols-4",
      5: "sm:grid-cols-3 lg:grid-cols-5",
      6: "sm:grid-cols-3 lg:grid-cols-6",
    };
    const deskCol = forceViewport === "mobile" ? "" : deskColsMap[layout.columnsDesktop] || "sm:grid-cols-2 lg:grid-cols-4";
    const alignItemsClass =
      layout.buttonWidth === "auto"
        ? layout.alignment === "left"
          ? "justify-items-start"
          : layout.alignment === "right"
          ? "justify-items-end"
          : layout.alignment === "center"
          ? "justify-items-center"
          : "justify-items-stretch"
        : "justify-items-stretch";
    return `grid ${mobileCol} ${deskCol} ${gapClass} ${alignItemsClass} items-stretch w-full`.trim();
  }

  const justifyMap: Record<EcosystemAlignment, string> = {
    left: "justify-start",
    center: "justify-center",
    right: "justify-end",
    space_between: "justify-between",
    space_around: "justify-around",
    space_evenly: "justify-evenly",
  };
  const justifyClass = justifyMap[layout.alignment] || "justify-center";
  return `flex flex-wrap items-stretch ${justifyClass} ${gapClass} w-full`.trim();
}

export function getEcosystemButtonClass(
  layout: EcosystemFooterLayout,
  forceViewport: "responsive" | "mobile" = "responsive"
): string {
  const baseGold =
    "inline-flex items-center justify-center gap-2 text-center bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] font-bold text-sm px-4 py-3 rounded-xl border border-[#F4EE8E]/60 shadow-lg hover:brightness-105 hover:-translate-y-0.5 transition leading-tight break-words min-h-[44px] max-w-full cursor-pointer";

  if (layout.mode === "grid") {
    return `${baseGold} ${layout.buttonWidth === "auto" ? "w-auto" : "w-full"}`;
  }

  if (forceViewport === "mobile") {
    if (layout.buttonWidth === "fill") return `${baseGold} flex-1 min-w-[140px]`;
    if (layout.buttonWidth === "equal") return `${baseGold} w-full`;
    return `${baseGold} w-auto`;
  }

  if (layout.buttonWidth === "fill") {
    return `${baseGold} w-full sm:w-auto sm:flex-1 sm:min-w-[168px]`;
  }
  if (layout.buttonWidth === "equal") {
    return `${baseGold} w-full sm:w-[192px]`;
  }
  return `${baseGold} w-full sm:w-auto`;
}
