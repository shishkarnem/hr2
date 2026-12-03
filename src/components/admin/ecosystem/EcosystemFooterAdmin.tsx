import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutGrid,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  GLASS_CARD_CLASS,
  GOLD_BUTTON_CLASS,
  GOLD_TEXT_CLASS,
  safeAuthToken,
} from "../panel/adminConfig";
import EcosystemProductsBlock from "@/components/ecosystem/EcosystemProductsBlock";
import {
  DEFAULT_ECOSYSTEM_LAYOUT,
  ECOSYSTEM_LAYOUT_PRESETS,
  EcosystemAlignment,
  EcosystemButtonWidthMode,
  EcosystemFooterLayout,
  EcosystemLayoutMode,
  EcosystemProductButton,
} from "@/components/ecosystem/ecosystemLayout";

interface Props {
  setToast: (t: { kind: "ok" | "err"; text: string } | null) => void;
}

const ALIGNMENT_OPTIONS: Array<{ value: EcosystemAlignment; label: string }> = [
  { value: "center", label: "По центру" },
  { value: "left", label: "По левому краю" },
  { value: "right", label: "По правому краю" },
  { value: "space_between", label: "По краям (равномерно)" },
  { value: "space_around", label: "Равномерно с отступами" },
  { value: "space_evenly", label: "Равные интервалы" },
];

const WIDTH_OPTIONS: Array<{ value: EcosystemButtonWidthMode; label: string }> = [
  { value: "equal", label: "Одинаковая ширина" },
  { value: "fill", label: "Растягивать по ширине" },
  { value: "auto", label: "По длине названия" },
];

export default function EcosystemFooterAdmin({ setToast }: Props) {
  const [products, setProducts] = useState<EcosystemProductButton[]>([]);
  const [layout, setLayout] = useState<EcosystemFooterLayout>(DEFAULT_ECOSYSTEM_LAYOUT);
  const [loading, setLoading] = useState(true);
  const [savingLayout, setSavingLayout] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewViewport, setPreviewViewport] = useState<"responsive" | "mobile">("responsive");

  // Add new product form
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newIsSupport, setNewIsSupport] = useState(false);
  const [newIsActive, setNewIsActive] = useState(true);
  const [creating, setCreating] = useState(false);

  // Edit product state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [editIsSupport, setEditIsSupport] = useState(false);
  const [editIsActive, setEditIsActive] = useState(true);

  // Delete confirm modal state
  const [pendingDelete, setPendingDelete] = useState<EcosystemProductButton | null>(null);

  const authHeaders = () => {
    const token = safeAuthToken();
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}`, "x-employer-token": token } : {}),
    };
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/ecosystem-footer", { headers: authHeaders() });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error || "Не удалось загрузить настройки экосистемы");
      }
      setProducts(Array.isArray(data.products) ? data.products : []);
      setLayout({ ...DEFAULT_ECOSYSTEM_LAYOUT, ...(data.layout || {}) });
    } catch (e: any) {
      setToast({ kind: "err", text: e?.message || "Ошибка загрузки настроек экосистемы" });
    } finally {
      setLoading(false);
    }
  }, [setToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const persistLayout = async (nextLayout: EcosystemFooterLayout, quiet = false) => {
    setSavingLayout(true);
    try {
      const res = await fetch("/api/admin/ecosystem-footer/layout", {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify(nextLayout),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Не удалось сохранить компоновку в базе данных");
      }
      setLayout(data.layout);
      if (!quiet) {
        setToast({ kind: "ok", text: "Компоновка кнопок сохранена в базе данных для всех пользователей" });
      }
    } catch (e: any) {
      setToast({ kind: "err", text: e?.message || "Ошибка сохранения компоновки" });
    } finally {
      setSavingLayout(false);
    }
  };

  const updateAndPersistLayout = (patch: Partial<EcosystemFooterLayout>) => {
    const next = { ...layout, ...patch };
    setLayout(next);
    persistLayout(next);
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    const url = newUrl.trim();
    if (!title || !url) {
      setToast({ kind: "err", text: "Заполните название и ссылку продукта" });
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/admin/ecosystem-footer/products", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title,
          url,
          is_support: newIsSupport,
          is_active: newIsActive,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.product) {
        throw new Error(data?.error || "Ошибка добавления кнопки");
      }
      setProducts((prev) => [...prev, data.product]);
      setNewTitle("");
      setNewUrl("");
      setNewIsSupport(false);
      setNewIsActive(true);
      setToast({ kind: "ok", text: `Кнопка «${data.product.title}» добавлена в базу данных` });
    } catch (err: any) {
      setToast({ kind: "err", text: err?.message || "Не удалось добавить кнопку" });
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (item: EcosystemProductButton) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditUrl(item.url);
    setEditIsSupport(item.is_support);
    setEditIsActive(item.is_active);
  };

  const saveEdit = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/ecosystem-footer/products/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({
          title: editTitle,
          url: editUrl,
          is_support: editIsSupport,
          is_active: editIsActive,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.product) {
        throw new Error(data?.error || "Не удалось обновить кнопку");
      }
      setProducts((prev) => prev.map((p) => (p.id === id ? data.product : p)));
      setEditingId(null);
      setToast({ kind: "ok", text: "Изменения сохранены в базе данных" });
    } catch (err: any) {
      setToast({ kind: "err", text: err?.message || "Ошибка обновления" });
    } finally {
      setBusyId(null);
    }
  };

  const toggleProductActive = async (item: EcosystemProductButton) => {
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/admin/ecosystem-footer/products/${encodeURIComponent(item.id)}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ is_active: !item.is_active }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.product) {
        throw new Error(data?.error || "Ошибка обновления видимости");
      }
      setProducts((prev) => prev.map((p) => (p.id === item.id ? data.product : p)));
      setToast({
        kind: "ok",
        text: data.product.is_active ? "Кнопка включена в подвале" : "Кнопка скрыта из подвала",
      });
    } catch (err: any) {
      setToast({ kind: "err", text: err?.message || "Не удалось изменить статус" });
    } finally {
      setBusyId(null);
    }
  };

  const moveProduct = async (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= products.length) return;
    const next = [...products];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setProducts(next);

    try {
      const res = await fetch("/api/admin/ecosystem-footer/products/reorder", {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ ids: next.map((p) => p.id) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.products)) {
        throw new Error(data?.error || "Не удалось сохранить порядок");
      }
      setProducts(data.products);
      setToast({ kind: "ok", text: "Порядок кнопок сохранён в базе данных" });
    } catch (err: any) {
      setToast({ kind: "err", text: err?.message || "Ошибка сортировки" });
      loadData();
    }
  };

  const executeDelete = async (item: EcosystemProductButton) => {
    setBusyId(item.id);
    setPendingDelete(null);
    try {
      const res = await fetch(`/api/admin/ecosystem-footer/products/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Ошибка удаления");
      }
      setProducts((prev) => prev.filter((p) => p.id !== item.id));
      setToast({ kind: "ok", text: `Кнопка «${item.title}» удалена` });
    } catch (err: any) {
      setToast({ kind: "err", text: err?.message || "Не удалось удалить кнопку" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 text-sm text-white">
      {/* Header */}
      <div className={`${GLASS_CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
        <div className="min-w-0 space-y-1">
          <h2 className={`text-lg font-bold flex items-center gap-2 ${GOLD_TEXT_CLASS}`}>
            <LayoutGrid className="w-5 h-5 text-[#E7C768] shrink-0" />
            <span>Продукты экосистемы и компоновка подвала</span>
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">
            Добавляйте неограниченное число кнопок и настраивайте их расположение. Все изменения сохраняются в базе данных и сразу применяются в подвале для всех посетителей.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-sm font-semibold bg-transparent border border-white/25 hover:border-[#E7C768] text-white inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 text-[#E7C768] ${loading ? "animate-spin" : ""}`} />
          <span>Обновить</span>
        </button>
      </div>

      {/* Live Preview */}
      <div className={`${GLASS_CARD_CLASS} p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className={`text-base font-bold ${GOLD_TEXT_CLASS}`}>
            Предпросмотр блока в подвале ({products.filter((p) => p.is_active).length} активных)
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPreviewViewport("responsive")}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                previewViewport === "responsive"
                  ? "border-[#E7C768] text-[#F4EE8E]"
                  : "border-white/20 text-white/85 hover:border-white/45"
              }`}
            >
              Широкий экран
            </button>
            <button
              type="button"
              onClick={() => setPreviewViewport("mobile")}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                previewViewport === "mobile"
                  ? "border-[#E7C768] text-[#F4EE8E]"
                  : "border-white/20 text-white/85 hover:border-white/45"
              }`}
            >
              Мобильный вид
            </button>
          </div>
        </div>

        <div className={previewViewport === "mobile" ? "max-w-[380px] mx-auto w-full" : "w-full"}>
          <EcosystemProductsBlock
            products={products}
            layout={layout}
            forceViewport={previewViewport}
            disableNavigation
          />
        </div>
      </div>

      {/* Layout System & Alignment */}
      <div className={`${GLASS_CARD_CLASS} p-5 space-y-5`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className={`text-base font-bold ${GOLD_TEXT_CLASS}`}>
              Система компоновок и выравнивания кнопок
            </h3>
            <p className="text-sm text-slate-200 mt-0.5">
              Выберите готовую схему или настройте параметры вручную — выбранная компоновка сразу сохраняется в базе данных.
            </p>
          </div>
          {savingLayout && (
            <span className="inline-flex items-center gap-1.5 text-sm text-[#E7C768] shrink-0">
              <Loader2 className="w-4 h-4 animate-spin" /> Сохранение...
            </span>
          )}
        </div>

        {/* Presets Grid (vertical wrap on mobile, no horizontal scroll) */}
        <div className="space-y-2">
          <div className="text-sm font-semibold text-white">Готовые схемы компоновки:</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {ECOSYSTEM_LAYOUT_PRESETS.map((preset) => {
              const isMatch =
                layout.mode === preset.patch.mode &&
                layout.alignment === preset.patch.alignment &&
                layout.buttonWidth === preset.patch.buttonWidth &&
                (preset.patch.columnsDesktop === undefined || layout.columnsDesktop === preset.patch.columnsDesktop);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updateAndPersistLayout(preset.patch)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-1 ${
                    isMatch
                      ? "border-[#E7C768] bg-transparent shadow-[0_0_20px_rgba(231,199,104,0.18)]"
                      : "border-white/20 hover:border-[#E7C768]/60 bg-transparent"
                  }`}
                >
                  <div className="text-sm font-bold text-[#F4EE8E] flex items-center justify-between gap-2">
                    <span className="break-words">{preset.label}</span>
                    {isMatch && <Check className="w-4 h-4 text-[#E7C768] shrink-0" />}
                  </div>
                  <div className="text-sm text-slate-200 leading-snug">{preset.hint}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fine-grained Layout Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-white/15">
          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-white block">Заголовок блока в подвале</span>
            <input
              type="text"
              value={layout.blockTitle}
              onChange={(e) => setLayout((l) => ({ ...l, blockTitle: e.target.value }))}
              placeholder="Продукты экосистемы"
              className="w-full bg-transparent text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-white block">Режим расположения</span>
            <select
              value={layout.mode}
              onChange={(e) => updateAndPersistLayout({ mode: e.target.value as EcosystemLayoutMode })}
              className="w-full bg-[#17344F] text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768]"
            >
              <option value="flex_wrap">Адаптивные строки (гибкое выравнивание)</option>
              <option value="grid">Фиксированная сетка по колонкам</option>
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-white block">Выравнивание и центрирование</span>
            <select
              value={layout.alignment}
              onChange={(e) => updateAndPersistLayout({ alignment: e.target.value as EcosystemAlignment })}
              className="w-full bg-[#17344F] text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768]"
            >
              {ALIGNMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-white block">Ширина кнопок</span>
            <select
              value={layout.buttonWidth}
              onChange={(e) => updateAndPersistLayout({ buttonWidth: e.target.value as EcosystemButtonWidthMode })}
              className="w-full bg-[#17344F] text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768]"
            >
              {WIDTH_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {layout.mode === "grid" && (
            <>
              <label className="space-y-1.5 block">
                <span className="text-sm font-semibold text-white block">Колонок на компьютере</span>
                <select
                  value={layout.columnsDesktop}
                  onChange={(e) => updateAndPersistLayout({ columnsDesktop: Number(e.target.value) })}
                  className="w-full bg-[#17344F] text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768]"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} в ряд
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 block">
                <span className="text-sm font-semibold text-white block">Колонок на телефоне</span>
                <select
                  value={layout.columnsMobile}
                  onChange={(e) => updateAndPersistLayout({ columnsMobile: Number(e.target.value) })}
                  className="w-full bg-[#17344F] text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768]"
                >
                  <option value={1}>1 кнопка в строке</option>
                  <option value={2}>2 кнопки в строке</option>
                </select>
              </label>
            </>
          )}

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-white block">Отступ между кнопками</span>
            <select
              value={layout.gapPx}
              onChange={(e) => updateAndPersistLayout({ gapPx: Number(e.target.value) })}
              className="w-full bg-[#17344F] text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768]"
            >
              <option value={8}>Компактный (8px)</option>
              <option value={10}>Средний (10px)</option>
              <option value={12}>Стандартный (12px)</option>
              <option value={16}>Свободный (16px)</option>
            </select>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={savingLayout}
            onClick={() => persistLayout(layout)}
            className={`w-full sm:w-auto px-5 py-2.5 rounded-xl text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50 ${GOLD_BUTTON_CLASS}`}
          >
            {savingLayout ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Сохранить компоновку в базе данных</span>
          </button>
        </div>
      </div>

      {/* Add New Button Form */}
      <form onSubmit={handleAddProduct} className={`${GLASS_CARD_CLASS} p-5 space-y-4`}>
        <h3 className={`text-base font-bold ${GOLD_TEXT_CLASS}`}>
          Добавить новый продукт экосистемы
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-white block">Название кнопки</span>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Например: ИИ-Аналитика"
              className="w-full bg-transparent text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768] placeholder:text-slate-300"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-sm font-semibold text-white block">Ссылка на продукт</span>
            <input
              type="text"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://example.ru/"
              className="w-full bg-transparent text-sm text-white px-3.5 py-2.5 rounded-xl border border-white/25 focus:outline-none focus:border-[#E7C768] placeholder:text-slate-300"
            />
          </label>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-white">
              <input
                type="checkbox"
                checked={newIsSupport}
                onChange={(e) => setNewIsSupport(e.target.checked)}
                className="w-4 h-4 accent-[#E7C768] rounded"
              />
              <span>Иконка Telegram рядом с названием</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-white">
              <input
                type="checkbox"
                checked={newIsActive}
                onChange={(e) => setNewIsActive(e.target.checked)}
                className="w-4 h-4 accent-[#E7C768] rounded"
              />
              <span>Показывать в подвале сразу</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={creating}
            className={`w-full sm:w-auto px-5 py-2.5 rounded-xl text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50 ${GOLD_BUTTON_CLASS}`}
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Добавить кнопку</span>
          </button>
        </div>
      </form>

      {/* Existing Buttons List */}
      <div className={`${GLASS_CARD_CLASS} p-5 space-y-4`}>
        <h3 className={`text-base font-bold ${GOLD_TEXT_CLASS}`}>
          Список кнопок экосистемы ({products.length})
        </h3>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-sm text-white">
            <Loader2 className="w-5 h-5 animate-spin text-[#E7C768]" />
            <span>Загрузка списка кнопок...</span>
          </div>
        ) : products.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-200">
            Список кнопок пуст. Добавьте первую кнопку через форму выше.
          </div>
        ) : (
          <div className="space-y-3">
            {products.map((item, idx) => {
              const isEditing = editingId === item.id;
              const isBusy = busyId === item.id;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-white/20 bg-transparent p-4 space-y-3"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="space-y-1 block">
                          <span className="text-sm text-slate-200 block">Название</span>
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full bg-transparent text-sm text-white px-3.5 py-2 rounded-xl border border-[#E7C768]/60 focus:outline-none focus:border-[#E7C768]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-sm text-slate-200 block">Ссылка</span>
                          <input
                            type="text"
                            value={editUrl}
                            onChange={(e) => setEditUrl(e.target.value)}
                            className="w-full bg-transparent text-sm text-white px-3.5 py-2 rounded-xl border border-[#E7C768]/60 focus:outline-none focus:border-[#E7C768]"
                          />
                        </label>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-white">
                            <input
                              type="checkbox"
                              checked={editIsSupport}
                              onChange={(e) => setEditIsSupport(e.target.checked)}
                              className="w-4 h-4 accent-[#E7C768] rounded"
                            />
                            <span>Иконка Telegram</span>
                          </label>
                          <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-white">
                            <input
                              type="checkbox"
                              checked={editIsActive}
                              onChange={(e) => setEditIsActive(e.target.checked)}
                              className="w-4 h-4 accent-[#E7C768] rounded"
                            />
                            <span>Активна</span>
                          </label>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-4 py-2 rounded-xl text-sm font-semibold border border-white/25 text-white hover:border-[#E7C768] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                            <span>Отмена</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => saveEdit(item.id)}
                            className={`px-4 py-2 rounded-xl text-sm inline-flex items-center gap-1.5 disabled:opacity-50 ${GOLD_BUTTON_CLASS}`}
                          >
                            <Save className="w-4 h-4" />
                            <span>Сохранить</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#E7C768] tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="text-sm font-bold text-white break-words">
                            {item.title}
                          </span>
                          <span className="text-sm text-slate-300">
                            · {item.is_active ? "Показывается" : "Скрыта"}
                          </span>
                          {item.is_support && (
                            <span className="text-sm text-[#E7C768]">· Иконка Telegram</span>
                          )}
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-[#E7C768] hover:underline inline-flex items-center gap-1.5 break-all"
                        >
                          <span>{item.url}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0 || isBusy}
                          onClick={() => moveProduct(idx, -1)}
                          title="Поднять выше"
                          className="p-2 rounded-xl border border-white/20 hover:border-[#E7C768] text-white disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp className="w-4 h-4 text-[#E7C768]" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === products.length - 1 || isBusy}
                          onClick={() => moveProduct(idx, 1)}
                          title="Опустить ниже"
                          className="p-2 rounded-xl border border-white/20 hover:border-[#E7C768] text-white disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="w-4 h-4 text-[#E7C768]" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => toggleProductActive(item)}
                          className="px-3 py-2 rounded-xl border border-white/20 hover:border-[#E7C768] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {item.is_active ? (
                            <>
                              <EyeOff className="w-4 h-4 text-[#E7C768]" />
                              <span>Скрыть</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4 text-[#E7C768]" />
                              <span>Показать</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEdit(item)}
                          className="px-3 py-2 rounded-xl border border-[#E7C768]/60 hover:border-[#E7C768] text-[#F4EE8E] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                          <span>Изменить</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setPendingDelete(item)}
                          className="px-3 py-2 rounded-xl border border-white/25 hover:border-[#E7C768] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 text-[#E7C768]" />
                          <span>Удалить</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete confirmation modal (AI Assistant modal visual standard) */}
      {pendingDelete &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[950] flex items-center justify-center p-4 bg-[#0D2032]/75 backdrop-blur-md"
            onClick={() => setPendingDelete(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-gradient-to-br from-[#17344F] via-[#1E4468] to-[#265582] border border-[#E7C768]/50 rounded-3xl p-6 space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.65)] text-white"
            >
              <h3 className={`text-base font-bold ${GOLD_TEXT_CLASS}`}>Удаление кнопки продукта</h3>
              <p className="text-sm text-white leading-relaxed">
                Удалить кнопку «{pendingDelete.title}» из блока «Продукты экосистемы»?
              </p>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingDelete(null)}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl border border-white/25 text-white text-sm font-semibold hover:border-[#E7C768] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={() => executeDelete(pendingDelete)}
                  className={`w-full sm:w-auto px-5 py-2 rounded-xl text-sm ${GOLD_BUTTON_CLASS}`}
                >
                  Удалить
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
