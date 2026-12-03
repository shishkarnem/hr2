// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import type { Server } from "http";
import { PWA_ICON_FALLBACKS } from "./pwaIconsFallback";
import {
  registerPwaAssetRoutes,
  isBuiltDistDir,
  setStaticAssetHeaders,
  type StaticRoots,
} from "./staticAssets";

describe("PWA static assets & embedded icon fallbacks", () => {
  let server: Server;
  let baseUrl = "";

  const emptyRoots: StaticRoots = {
    projectRoot: "/nonexistent-root-for-test",
    distPath: "/nonexistent-dist-for-test",
    distIndexExists: false,
    publicPath: "/nonexistent-public-for-test",
    publicExists: false,
  };

  beforeAll(async () => {
    const app = express();
    registerPwaAssetRoutes(app, emptyRoots);
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("embeds valid PNG buffers for all manifest & push PWA icons", () => {
    const pngPaths = [
      "/icons/pwa/pwa-192x192.png",
      "/icons/pwa/pwa-512x512.png",
      "/icons/pwa/pwa-maskable-192x192.png",
      "/icons/pwa/pwa-maskable-512x512.png",
      "/icons/pwa/badge-72x72.png",
      "/icons/apple/apple-touch-icon.png",
      "/icons/apple/apple-touch-icon-120x120.png",
      "/icons/apple/apple-touch-icon-152x152.png",
      "/icons/apple/apple-touch-icon-167x167.png",
      "/icons/seo/favicon-120x120.png",
      "/icons/seo/favicon-192x192.png",
      "/icons/seo/mstile-150x150.png",
      "/icons/favicon/favicon-48x48.png",
      "/icons/favicon/favicon-96x96.png",
      "/icons/favicon/favicon-32x32.png",
      "/icons/favicon/favicon-16x16.png",
    ];
    for (const p of pngPaths) {
      const asset = PWA_ICON_FALLBACKS[p];
      expect(asset, `Missing fallback for ${p}`).toBeDefined();
      expect(asset.contentType).toBe("image/png");
      expect(asset.buffer.subarray(0, 4).toString("hex")).toBe("89504e47");
    }
    expect(PWA_ICON_FALLBACKS["/icons/seo/browserconfig.xml"]?.contentType).toContain("xml");
    expect(PWA_ICON_FALLBACKS["/icons/seo/yandex-tableau.json"]?.contentType).toContain("json");
    const svgAsset = PWA_ICON_FALLBACKS["/icons/favicon/icon.svg"];
    expect(svgAsset?.contentType).toBe("image/svg+xml");
    const svgText = svgAsset.buffer.toString("utf8");
    expect(svgText).not.toContain("rrBg");
    expect(svgText).not.toContain("M124 352");
    expect(svgText).toContain("data:image/png;base64,");
  });

  it("serves /icons/pwa/pwa-192x192.png and sibling PWA/Apple/SEO assets with 200 even when disk paths are missing", async () => {
    const res192 = await fetch(`${baseUrl}/icons/pwa/pwa-192x192.png`);
    expect(res192.status).toBe(200);
    expect(res192.headers.get("content-type")).toBe("image/png");
    const buf = Buffer.from(await res192.arrayBuffer());
    expect(buf.subarray(0, 4).toString("hex")).toBe("89504e47");
    expect(buf.length).toBe(PWA_ICON_FALLBACKS["/icons/pwa/pwa-192x192.png"].buffer.length);

    for (const p of [
      "/icons/seo/favicon-120x120.png",
      "/icons/apple/apple-touch-icon-152x152.png",
      "/icons/apple/apple-touch-icon-167x167.png",
    ]) {
      const r = await fetch(`${baseUrl}${p}`);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toBe("image/png");
      const b = Buffer.from(await r.arrayBuffer());
      expect(b.subarray(0, 4).toString("hex")).toBe("89504e47");
    }

    const resManifest = await fetch(`${baseUrl}/manifest.webmanifest`);
    expect(resManifest.status).toBe(200);
    expect(resManifest.headers.get("content-type")).toContain("application/manifest+json");

    const resSw = await fetch(`${baseUrl}/sw.js`);
    expect(resSw.status).toBe(200);
    expect(resSw.headers.get("content-type")).toContain("application/javascript");

    const resPushSw = await fetch(`${baseUrl}/push-sw.js`);
    expect(resPushSw.status).toBe(200);
    expect(resPushSw.headers.get("content-type")).toContain("application/javascript");

    const resFav = await fetch(`${baseUrl}/favicon.ico`);
    expect(resFav.status).toBe(200);
  });

  it("never treats the source root containing /src/main.tsx as a built dist directory", () => {
    expect(isBuiltDistDir(process.cwd())).toBe(false);
  });

  it("sets strict module-compatible MIME types for .js, .mjs, and .wasm assets", () => {
    const headers: Record<string, string> = {};
    const fakeRes = {
      setHeader(k: string, v: string) {
        headers[k.toLowerCase()] = v;
      },
    } as any;

    setStaticAssetHeaders(fakeRes, "/app/dist/assets/index-123.js");
    expect(headers["content-type"]).toBe("application/javascript; charset=utf-8");

    setStaticAssetHeaders(fakeRes, "/app/dist/assets/pdf.worker.min.mjs");
    expect(headers["content-type"]).toBe("application/javascript; charset=utf-8");

    setStaticAssetHeaders(fakeRes, "/app/dist/assets/module.wasm");
    expect(headers["content-type"]).toBe("application/wasm");
  });

  it("does not invoke clients.claim() in SW fallbacks or public/push-sw.js and disables modulePreload in vite.config.ts", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const resSw = await fetch(`${baseUrl}/sw.js`);
    const swText = await resSw.text();
    expect(swText).not.toContain("clients.claim");

    const resPushSw = await fetch(`${baseUrl}/push-sw.js`);
    const pushSwText = await resPushSw.text();
    expect(pushSwText).not.toContain("clients.claim");

    const publicPushSw = fs.readFileSync(path.join(process.cwd(), "public", "push-sw.js"), "utf8");
    expect(publicPushSw).not.toContain("clients.claim");

    const viteCfg = fs.readFileSync(path.join(process.cwd(), "vite.config.ts"), "utf8");
    expect(viteCfg).toContain("modulePreload: false");
    expect(viteCfg).toContain("clientsClaim: false");
    expect(viteCfg).toContain('"**/version.json"');
    expect(viteCfg).toContain('"assets/**"');
  });
});
