// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import http from "http";

const mockAuth = vi.hoisted(() => ({
  isAuthorizedAdminOrSysAdmin: vi.fn(async () => false),
}));

const mockDb = vi.hoisted(() => {
  const products = new Map<string, any>();
  const settings = new Map<string, string>();
  return { products, settings };
});

vi.mock("../../admin/authAndTelegram", () => ({
  isAuthorizedAdminOrSysAdmin: (...args: any[]) => mockAuth.isAuthorizedAdminOrSysAdmin(...args),
}));

vi.mock("../../../db/protalkDb", () => ({
  queryAllPg: vi.fn(async (sql: string) => {
    if (sql.includes("FROM ecosystem_products")) {
      return Array.from(mockDb.products.values()).sort(
        (a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)
      );
    }
    return [];
  }),
  queryGetPg: vi.fn(async (sql: string, params: any[] = []) => {
    if (sql.includes("FROM system_settings") && params[0]) {
      const val = mockDb.settings.get(String(params[0]));
      return val !== undefined ? { value: val } : null;
    }
    if (sql.includes("COUNT(*)") && sql.includes("FROM ecosystem_products")) {
      return { cnt: mockDb.products.size };
    }
    if (sql.includes("MAX(sort_order)") && sql.includes("FROM ecosystem_products")) {
      let maxOrd = -1;
      for (const p of mockDb.products.values()) {
        if (Number(p.sort_order ?? 0) > maxOrd) maxOrd = Number(p.sort_order ?? 0);
      }
      return { max_ord: maxOrd };
    }
    if (sql.includes("FROM ecosystem_products WHERE id = ?")) {
      return mockDb.products.get(String(params[0])) || null;
    }
    return null;
  }),
  executeProTalkQuery: vi.fn(async (sql: string, params: any[] = []) => {
    if (sql.includes("INSERT INTO ecosystem_products")) {
      const [id, title, url, is_support, is_active, sort_order] = params;
      if (sql.includes("ON CONFLICT (id) DO NOTHING") && mockDb.products.has(String(id))) {
        return { rows: [], rowCount: 0 };
      }
      mockDb.products.set(String(id), {
        id: String(id),
        title: String(title),
        url: String(url),
        is_support: Boolean(is_support),
        is_active: Boolean(is_active),
        sort_order: Number(sort_order ?? 0),
      });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("UPDATE ecosystem_products SET sort_order")) {
      const [sort_order, id] = params;
      const item = mockDb.products.get(String(id));
      if (item) item.sort_order = Number(sort_order);
      return { rows: [], rowCount: item ? 1 : 0 };
    }
    if (sql.includes("UPDATE ecosystem_products") && sql.includes("WHERE id = ?")) {
      const [title, url, is_support, is_active, sort_order, id] = params;
      const item = mockDb.products.get(String(id));
      if (!item) return { rows: [], rowCount: 0 };
      mockDb.products.set(String(id), {
        ...item,
        title: String(title),
        url: String(url),
        is_support: Boolean(is_support),
        is_active: Boolean(is_active),
        sort_order: Number(sort_order),
      });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("DELETE FROM ecosystem_products WHERE id = ?")) {
      const deleted = mockDb.products.delete(String(params[0]));
      return { rows: [], rowCount: deleted ? 1 : 0 };
    }
    if (sql.includes("INSERT INTO system_settings")) {
      const [key, value] = params;
      if (sql.includes("ON CONFLICT (key) DO NOTHING") && mockDb.settings.has(String(key))) {
        return { rows: [], rowCount: 0 };
      }
      mockDb.settings.set(String(key), String(value));
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  }),
}));

import { ecosystemRouter } from "../ecosystemRoutes";
import {
  DEFAULT_ECOSYSTEM_LAYOUT,
  INITIAL_ECOSYSTEM_PRODUCTS,
  normalizeEcosystemLayout,
  sanitizeEcosystemUrl,
} from "../../../services/ecosystem/ecosystemFooterService";
import {
  getEcosystemButtonClass,
  getEcosystemContainerClass,
} from "../../../../src/components/ecosystem/ecosystemLayout";

async function invokeEcosystemApi(
  method: "GET" | "POST" | "PUT" | "DELETE",
  urlPath: string,
  body?: any
): Promise<{ status: number; json: any }> {
  const app = express();
  app.use(express.json());
  app.use("/api", ecosystemRouter);

  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      try {
        const addr = server.address() as any;
        const res = await fetch(`http://127.0.0.1:${addr.port}${urlPath}`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const json = await res.json();
        resolve({ status: res.status, json });
      } catch (err) {
        reject(err);
      } finally {
        server.close();
      }
    });
  });
}

describe("ecosystemFooterService helpers & frontend layout utilities", () => {
  it("sanitizeEcosystemUrl blocks unsafe schemes and preserves valid links", () => {
    expect(sanitizeEcosystemUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeEcosystemUrl("data:text/html,<script>")).toBe("");
    expect(sanitizeEcosystemUrl("vbscript:msgbox(1)")).toBe("");
    expect(sanitizeEcosystemUrl("file:///etc/passwd")).toBe("");
    expect(sanitizeEcosystemUrl("/offer")).toBe("/offer");
    expect(sanitizeEcosystemUrl("https://rent-rop.com")).toBe("https://rent-rop.com/");
    expect(sanitizeEcosystemUrl("http://example.ru/app")).toBe("http://example.ru/app");
    expect(sanitizeEcosystemUrl("iismm.ru")).toBe("https://iismm.ru/");
  });

  it("normalizeEcosystemLayout validates and clamps fields", () => {
    const normalized = normalizeEcosystemLayout({
      mode: "grid",
      alignment: "space_evenly",
      columnsDesktop: 99,
      columnsMobile: 0,
      buttonWidth: "fill",
      gapPx: 16,
      blockTitle: "  Мои сервисы  ",
    });
    expect(normalized).toEqual({
      mode: "grid",
      alignment: "space_evenly",
      columnsDesktop: 6,
      columnsMobile: 1,
      buttonWidth: "fill",
      gapPx: 16,
      blockTitle: "Мои сервисы",
    });

    expect(normalizeEcosystemLayout({ mode: "unknown", alignment: "bad", gapPx: 999 })).toEqual(
      DEFAULT_ECOSYSTEM_LAYOUT
    );
  });

  it("getEcosystemContainerClass & getEcosystemButtonClass support all alignments and unified gold buttons", () => {
    const alignCases: Array<[any, string]> = [
      ["left", "justify-start"],
      ["center", "justify-center"],
      ["right", "justify-end"],
      ["space_between", "justify-between"],
      ["space_around", "justify-around"],
      ["space_evenly", "justify-evenly"],
    ];

    for (const [alignment, expectedCls] of alignCases) {
      const cls = getEcosystemContainerClass({ ...DEFAULT_ECOSYSTEM_LAYOUT, mode: "flex_wrap", alignment });
      expect(cls).toContain("flex flex-wrap");
      expect(cls).toContain(expectedCls);
    }

    const gridCls = getEcosystemContainerClass(
      { ...DEFAULT_ECOSYSTEM_LAYOUT, mode: "grid", columnsDesktop: 5, columnsMobile: 2 },
      "responsive"
    );
    expect(gridCls).toContain("grid-cols-2");
    expect(gridCls).toContain("lg:grid-cols-5");

    const gridMobCls = getEcosystemContainerClass(
      { ...DEFAULT_ECOSYSTEM_LAYOUT, mode: "grid", columnsDesktop: 5, columnsMobile: 1 },
      "mobile"
    );
    expect(gridMobCls).toContain("grid-cols-1");
    expect(gridMobCls).not.toContain("lg:grid-cols-5");

    const btnCls = getEcosystemButtonClass({ ...DEFAULT_ECOSYSTEM_LAYOUT, buttonWidth: "equal" });
    expect(btnCls).toContain("from-[#F4EE8E]");
    expect(btnCls).toContain("to-[#D99E41]");
  });
});

describe("ecosystemRouter public & admin endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.isAuthorizedAdminOrSysAdmin.mockResolvedValue(false);
  });

  it("GET /api/ecosystem-footer is public and returns seeded products + layout", async () => {
    const res = await invokeEcosystemApi("GET", "/api/ecosystem-footer");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.json.products)).toBe(true);
    expect(res.json.products.length).toBeGreaterThanOrEqual(INITIAL_ECOSYSTEM_PRODUCTS.length);
    expect(res.json.layout.blockTitle).toBe("Продукты экосистемы");
  });

  it("Admin ecosystem routes reject unauthenticated callers with 401", async () => {
    const r1 = await invokeEcosystemApi("GET", "/api/admin/ecosystem-footer");
    const r2 = await invokeEcosystemApi("PUT", "/api/admin/ecosystem-footer/layout", { alignment: "left" });
    const r3 = await invokeEcosystemApi("POST", "/api/admin/ecosystem-footer/products", {
      title: "Новый",
      url: "https://example.com",
    });
    const r4 = await invokeEcosystemApi("PUT", "/api/admin/ecosystem-footer/products/reorder", { ids: [] });
    const r5 = await invokeEcosystemApi("PUT", "/api/admin/ecosystem-footer/products/eco-1", { title: "X" });
    const r6 = await invokeEcosystemApi("DELETE", "/api/admin/ecosystem-footer/products/eco-1");

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
    expect(r5.status).toBe(401);
    expect(r6.status).toBe(401);
  });

  it("Admin CRUD, layout saving, reordering, and public visibility work end-to-end", async () => {
    mockAuth.isAuthorizedAdminOrSysAdmin.mockResolvedValue(true);

    const layoutRes = await invokeEcosystemApi("PUT", "/api/admin/ecosystem-footer/layout", {
      mode: "flex_wrap",
      alignment: "space_between",
      buttonWidth: "fill",
      gapPx: 16,
      blockTitle: "Сервисы экосистемы",
    });
    expect(layoutRes.status).toBe(200);
    expect(layoutRes.json.layout.alignment).toBe("space_between");
    expect(layoutRes.json.layout.blockTitle).toBe("Сервисы экосистемы");

    const badCreate = await invokeEcosystemApi("POST", "/api/admin/ecosystem-footer/products", {
      title: "XSS",
      url: "javascript:alert(1)",
    });
    expect(badCreate.status).toBe(400);

    const created = await invokeEcosystemApi("POST", "/api/admin/ecosystem-footer/products", {
      title: "Новый сервис ИИ",
      url: "https://new-ai.example.ru",
      is_support: false,
      is_active: true,
    });
    expect(created.status).toBe(200);
    const createdId = created.json.product.id;
    expect(created.json.product.title).toBe("Новый сервис ИИ");

    const updated = await invokeEcosystemApi("PUT", `/api/admin/ecosystem-footer/products/${createdId}`, {
      title: "Обновлённый сервис",
      is_active: false,
    });
    expect(updated.status).toBe(200);
    expect(updated.json.product.title).toBe("Обновлённый сервис");
    expect(updated.json.product.is_active).toBe(false);

    // Inactive item is hidden from public footer, visible in admin footer
    const pubData = await invokeEcosystemApi("GET", "/api/ecosystem-footer");
    expect(pubData.json.products.some((p: any) => p.id === createdId)).toBe(false);
    expect(pubData.json.layout.alignment).toBe("space_between");

    const admData = await invokeEcosystemApi("GET", "/api/admin/ecosystem-footer");
    expect(admData.json.products.some((p: any) => p.id === createdId)).toBe(true);

    // Reorder puts createdId first
    const allIds = admData.json.products.map((p: any) => p.id).filter((id: string) => id !== createdId);
    const reorderRes = await invokeEcosystemApi("PUT", "/api/admin/ecosystem-footer/products/reorder", {
      ids: [createdId, ...allIds],
    });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.json.products[0].id).toBe(createdId);

    const deleted = await invokeEcosystemApi("DELETE", `/api/admin/ecosystem-footer/products/${createdId}`);
    expect(deleted.status).toBe(200);
    expect(deleted.json.success).toBe(true);
  });
});
