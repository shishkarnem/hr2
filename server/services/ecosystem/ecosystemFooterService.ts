import { executeProTalkQuery, queryAllPg, queryGetPg } from "../../db/protalkDb";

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

const LAYOUT_SETTINGS_KEY = "ecosystem_footer_config";
const SEEDED_SETTINGS_KEY = "ecosystem_products_seeded";

export const DEFAULT_ECOSYSTEM_LAYOUT: EcosystemFooterLayout = {
  mode: "flex_wrap",
  alignment: "center",
  columnsDesktop: 4,
  columnsMobile: 2,
  buttonWidth: "equal",
  gapPx: 12,
  blockTitle: "Продукты экосистемы",
};

export const INITIAL_ECOSYSTEM_PRODUCTS: Array<Omit<EcosystemProductButton, "created_at" | "updated_at">> = [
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

const VALID_MODES = new Set<EcosystemLayoutMode>(["flex_wrap", "grid"]);
const VALID_ALIGNMENTS = new Set<EcosystemAlignment>([
  "left",
  "center",
  "right",
  "space_between",
  "space_around",
  "space_evenly",
]);
const VALID_WIDTH_MODES = new Set<EcosystemButtonWidthMode>(["auto", "equal", "fill"]);
const VALID_GAPS = new Set([8, 10, 12, 16]);

export function sanitizeEcosystemUrl(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^(javascript|data|vbscript|file):/i.test(s)) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const parsed = new URL(s.includes("://") ? s : `https://${s}`);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

export function normalizeEcosystemLayout(raw: any): EcosystemFooterLayout {
  const src = raw && typeof raw === "object" ? raw : {};
  const mode: EcosystemLayoutMode = VALID_MODES.has(src.mode) ? src.mode : DEFAULT_ECOSYSTEM_LAYOUT.mode;
  const alignment: EcosystemAlignment = VALID_ALIGNMENTS.has(src.alignment)
    ? src.alignment
    : DEFAULT_ECOSYSTEM_LAYOUT.alignment;
  const buttonWidth: EcosystemButtonWidthMode = VALID_WIDTH_MODES.has(src.buttonWidth)
    ? src.buttonWidth
    : DEFAULT_ECOSYSTEM_LAYOUT.buttonWidth;
  const rawDesk = Number(src.columnsDesktop);
  const columnsDesktop = Number.isFinite(rawDesk) ? Math.min(6, Math.max(2, Math.round(rawDesk))) : 4;
  const rawMob = Number(src.columnsMobile);
  const columnsMobile = Number.isFinite(rawMob) ? Math.min(2, Math.max(1, Math.round(rawMob))) : 2;
  const rawGap = Number(src.gapPx);
  const gapPx = VALID_GAPS.has(rawGap) ? rawGap : 12;
  const blockTitle =
    typeof src.blockTitle === "string" && src.blockTitle.trim()
      ? src.blockTitle.trim().slice(0, 120)
      : DEFAULT_ECOSYSTEM_LAYOUT.blockTitle;

  return {
    mode,
    alignment,
    columnsDesktop,
    columnsMobile,
    buttonWidth,
    gapPx,
    blockTitle,
  };
}

let ensurePromise: Promise<void> | null = null;

export async function ensureEcosystemFooterSeeded(): Promise<void> {
  if (ensurePromise) return ensurePromise;
  ensurePromise = (async () => {
    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS ecosystem_products (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        is_support BOOLEAN DEFAULT FALSE,
        is_active BOOLEAN DEFAULT TRUE,
        sort_order INTEGER DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS system_settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    const seededFlag = await queryGetPg<{ value: string }>(
      `SELECT value FROM system_settings WHERE key = ? LIMIT 1`,
      [SEEDED_SETTINGS_KEY]
    );
    const countRow = await queryGetPg<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM ecosystem_products`
    );
    const existingCount = Number(countRow?.cnt || 0);

    if (!seededFlag && existingCount === 0) {
      for (const item of INITIAL_ECOSYSTEM_PRODUCTS) {
        await executeProTalkQuery(
          `INSERT INTO ecosystem_products (id, title, url, is_support, is_active, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
           ON CONFLICT (id) DO NOTHING`,
          [item.id, item.title, item.url, item.is_support, item.is_active, item.sort_order]
        );
      }
      await executeProTalkQuery(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES (?, '1', NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [SEEDED_SETTINGS_KEY]
      );
    } else if (!seededFlag && existingCount > 0) {
      await executeProTalkQuery(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES (?, '1', NOW())
         ON CONFLICT (key) DO NOTHING`,
        [SEEDED_SETTINGS_KEY]
      );
    }

    const layoutRow = await queryGetPg<{ value: string }>(
      `SELECT value FROM system_settings WHERE key = ? LIMIT 1`,
      [LAYOUT_SETTINGS_KEY]
    );
    if (!layoutRow) {
      await executeProTalkQuery(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES (?, ?, NOW())
         ON CONFLICT (key) DO NOTHING`,
        [LAYOUT_SETTINGS_KEY, JSON.stringify(DEFAULT_ECOSYSTEM_LAYOUT)]
      );
    }
  })().catch((err) => {
    ensurePromise = null;
    throw err;
  });
  return ensurePromise;
}

function mapProductRow(r: any): EcosystemProductButton {
  return {
    id: String(r.id),
    title: String(r.title || ""),
    url: String(r.url || ""),
    is_support: Boolean(r.is_support === true || r.is_support === 1 || r.is_support === "1" || r.is_support === "true"),
    is_active: r.is_active === undefined || r.is_active === null
      ? true
      : Boolean(r.is_active === true || r.is_active === 1 || r.is_active === "1" || r.is_active === "true"),
    sort_order: Number(r.sort_order ?? 0) || 0,
  };
}

export async function getEcosystemFooterData(options?: { includeInactive?: boolean }): Promise<{
  products: EcosystemProductButton[];
  layout: EcosystemFooterLayout;
}> {
  await ensureEcosystemFooterSeeded();

  const [rows, layoutRow] = await Promise.all([
    queryAllPg(
      `SELECT id, title, url, is_support, is_active, sort_order
       FROM ecosystem_products
       ORDER BY sort_order ASC, created_at ASC, id ASC`
    ),
    queryGetPg<{ value: string }>(
      `SELECT value FROM system_settings WHERE key = ? LIMIT 1`,
      [LAYOUT_SETTINGS_KEY]
    ),
  ]);

  let parsedLayout: any = DEFAULT_ECOSYSTEM_LAYOUT;
  if (layoutRow?.value) {
    try {
      parsedLayout = JSON.parse(layoutRow.value);
    } catch {}
  }

  const allProducts = (rows || []).map(mapProductRow);
  const products = options?.includeInactive ? allProducts : allProducts.filter((p) => p.is_active);

  return {
    products,
    layout: normalizeEcosystemLayout(parsedLayout),
  };
}

export async function saveEcosystemLayout(input: any): Promise<EcosystemFooterLayout> {
  await ensureEcosystemFooterSeeded();
  const normalized = normalizeEcosystemLayout(input);
  await executeProTalkQuery(
    `INSERT INTO system_settings (key, value, updated_at)
     VALUES (?, ?, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [LAYOUT_SETTINGS_KEY, JSON.stringify(normalized)]
  );
  return normalized;
}

export async function createEcosystemProduct(input: {
  title: unknown;
  url: unknown;
  is_support?: unknown;
  is_active?: unknown;
}): Promise<EcosystemProductButton> {
  await ensureEcosystemFooterSeeded();
  const title = String(input.title || "").trim().slice(0, 120);
  if (!title) {
    throw new Error("Укажите название продукта");
  }
  const url = sanitizeEcosystemUrl(input.url);
  if (!url) {
    throw new Error("Укажите корректную ссылку на продукт (https://...)");
  }

  const maxRow = await queryGetPg<{ max_ord: number }>(
    `SELECT COALESCE(MAX(sort_order), -1)::int AS max_ord FROM ecosystem_products`
  );
  const nextOrder = Number(maxRow?.max_ord ?? -1) + 1;
  const id = `eco-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const isSupport = Boolean(input.is_support);
  const isActive = input.is_active === undefined ? true : Boolean(input.is_active);

  await executeProTalkQuery(
    `INSERT INTO ecosystem_products (id, title, url, is_support, is_active, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
    [id, title, url, isSupport, isActive, nextOrder]
  );

  return {
    id,
    title,
    url,
    is_support: isSupport,
    is_active: isActive,
    sort_order: nextOrder,
  };
}

export async function updateEcosystemProduct(
  id: string,
  input: {
    title?: unknown;
    url?: unknown;
    is_support?: unknown;
    is_active?: unknown;
    sort_order?: unknown;
  }
): Promise<EcosystemProductButton | null> {
  await ensureEcosystemFooterSeeded();
  const existing = await queryGetPg<any>(
    `SELECT id, title, url, is_support, is_active, sort_order FROM ecosystem_products WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!existing) return null;

  const current = mapProductRow(existing);
  const title =
    input.title !== undefined ? String(input.title || "").trim().slice(0, 120) : current.title;
  if (!title) {
    throw new Error("Название продукта не может быть пустым");
  }
  const url =
    input.url !== undefined ? sanitizeEcosystemUrl(input.url) : current.url;
  if (!url) {
    throw new Error("Укажите корректную ссылку на продукт (https://...)");
  }
  const isSupport =
    input.is_support !== undefined ? Boolean(input.is_support) : current.is_support;
  const isActive =
    input.is_active !== undefined ? Boolean(input.is_active) : current.is_active;
  const sortOrder =
    input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))
      ? Number(input.sort_order)
      : current.sort_order;

  await executeProTalkQuery(
    `UPDATE ecosystem_products
     SET title = ?, url = ?, is_support = ?, is_active = ?, sort_order = ?, updated_at = NOW()
     WHERE id = ?`,
    [title, url, isSupport, isActive, sortOrder, id]
  );

  return {
    id,
    title,
    url,
    is_support: isSupport,
    is_active: isActive,
    sort_order: sortOrder,
  };
}

export async function reorderEcosystemProducts(ids: string[]): Promise<EcosystemProductButton[]> {
  await ensureEcosystemFooterSeeded();
  const cleanIds = Array.isArray(ids)
    ? Array.from(new Set(ids.map((x) => String(x || "").trim()).filter(Boolean)))
    : [];

  for (let i = 0; i < cleanIds.length; i++) {
    await executeProTalkQuery(
      `UPDATE ecosystem_products SET sort_order = ?, updated_at = NOW() WHERE id = ?`,
      [i, cleanIds[i]]
    );
  }
  const data = await getEcosystemFooterData({ includeInactive: true });
  return data.products;
}

export async function deleteEcosystemProduct(id: string): Promise<boolean> {
  await ensureEcosystemFooterSeeded();
  const existing = await queryGetPg<{ id: string }>(
    `SELECT id FROM ecosystem_products WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!existing) return false;
  await executeProTalkQuery(`DELETE FROM ecosystem_products WHERE id = ?`, [id]);
  return true;
}
