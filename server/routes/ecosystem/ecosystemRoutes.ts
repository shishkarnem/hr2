import { Router, Request, Response } from "express";
import { isAuthorizedAdminOrSysAdmin } from "../admin/authAndTelegram";
import {
  createEcosystemProduct,
  deleteEcosystemProduct,
  getEcosystemFooterData,
  reorderEcosystemProducts,
  saveEcosystemLayout,
  updateEcosystemProduct,
} from "../../services/ecosystem/ecosystemFooterService";

export const ecosystemRouter = Router();

// Public read endpoint for landing footer (always returns authoritative PostgreSQL data)
ecosystemRouter.get("/ecosystem-footer", async (_req: Request, res: Response) => {
  try {
    const data = await getEcosystemFooterData({ includeInactive: false });
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка загрузки продуктов экосистемы" });
  }
});

// Admin endpoints (authenticated admin/super_admin only)
ecosystemRouter.get("/admin/ecosystem-footer", async (req: Request, res: Response) => {
  if (!(await isAuthorizedAdminOrSysAdmin(req))) {
    return res.status(401).json({ error: "Требуется авторизация администратора" });
  }
  try {
    const data = await getEcosystemFooterData({ includeInactive: true });
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка загрузки настроек экосистемы" });
  }
});

ecosystemRouter.put("/admin/ecosystem-footer/layout", async (req: Request, res: Response) => {
  if (!(await isAuthorizedAdminOrSysAdmin(req))) {
    return res.status(401).json({ error: "Требуется авторизация администратора" });
  }
  try {
    const layout = await saveEcosystemLayout(req.body || {});
    return res.json({ success: true, layout });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось сохранить компоновку" });
  }
});

ecosystemRouter.post("/admin/ecosystem-footer/products", async (req: Request, res: Response) => {
  if (!(await isAuthorizedAdminOrSysAdmin(req))) {
    return res.status(401).json({ error: "Требуется авторизация администратора" });
  }
  try {
    const product = await createEcosystemProduct(req.body || {});
    return res.json({ success: true, product });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось добавить продукт" });
  }
});

ecosystemRouter.put("/admin/ecosystem-footer/products/reorder", async (req: Request, res: Response) => {
  if (!(await isAuthorizedAdminOrSysAdmin(req))) {
    return res.status(401).json({ error: "Требуется авторизация администратора" });
  }
  try {
    const products = await reorderEcosystemProducts(req.body?.ids);
    return res.json({ success: true, products });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось обновить порядок кнопок" });
  }
});

ecosystemRouter.put("/admin/ecosystem-footer/products/:id", async (req: Request, res: Response) => {
  if (!(await isAuthorizedAdminOrSysAdmin(req))) {
    return res.status(401).json({ error: "Требуется авторизация администратора" });
  }
  try {
    const updated = await updateEcosystemProduct(String(req.params.id), req.body || {});
    if (!updated) {
      return res.status(404).json({ error: "Кнопка продукта не найдена" });
    }
    return res.json({ success: true, product: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось обновить кнопку" });
  }
});

ecosystemRouter.delete("/admin/ecosystem-footer/products/:id", async (req: Request, res: Response) => {
  if (!(await isAuthorizedAdminOrSysAdmin(req))) {
    return res.status(401).json({ error: "Требуется авторизация администратора" });
  }
  try {
    const deleted = await deleteEcosystemProduct(String(req.params.id));
    if (!deleted) {
      return res.status(404).json({ error: "Кнопка продукта не найдена" });
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Не удалось удалить кнопку" });
  }
});
