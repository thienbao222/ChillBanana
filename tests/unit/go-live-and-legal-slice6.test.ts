import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      create: vi.fn().mockResolvedValue({ id: "el-1" }),
      update: vi.fn().mockResolvedValue({ id: "el-1" }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  },
}));

import { sendOrderCreatedEmail, getRecentSentEmails } from "@/lib/mailer";
import { shouldAllowDemoFallbackRate } from "@/features/pricing/exchange-rate";

describe("Slice 6 — Customer Tracking, Legal/SEO & 3 Go-Live Guards", () => {
  const origAppEnv = process.env.APP_ENV;
  const origEmailMode = process.env.EMAIL_MODE;

  afterEach(() => {
    if (origAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = origAppEnv;
    if (origEmailMode === undefined) delete process.env.EMAIL_MODE;
    else process.env.EMAIL_MODE = origEmailMode;
  });

  describe("Chốt chặn Go-Live 1: Seed & Migration Safety", () => {
    it("scripts/vercel-build.js đặt fatal=true cho prisma:migrate:deploy và không chạy prisma:seed trên production", () => {
      const content = fs.readFileSync(path.resolve("scripts/vercel-build.js"), "utf-8");
      expect(content).toContain('runNpmWithRetry(["run", "prisma:migrate:deploy"], 2, 2000, migrationEnv, true)');
      expect(content).not.toMatch(/runNpmWithRetry\(\["run",\s*"prisma:seed"\]\s*,\s*1\s*,\s*1000\s*,\s*migrationEnv,\s*false\)/);
    });

    it("prisma/seed.js tự chặn khi APP_ENV=production", () => {
      const content = fs.readFileSync(path.resolve("prisma/seed.js"), "utf-8");
      expect(content).toContain('process.env.APP_ENV === "production"');
    });
  });

  describe("Chốt chặn Go-Live 2: Chữ demo trong Email xác nhận đơn", () => {
    it("APP_ENV=production: KHÔNG chứa chữ 'Không chuyển khoản thật' hay 'chỉ dành cho kiểm thử'", async () => {
      process.env.APP_ENV = "production";
      process.env.EMAIL_MODE = "mock";

      await sendOrderCreatedEmail({
        id: "ord-prod-1",
        orderCode: "CB-PROD-01",
        customerName: "Nguyễn Văn A",
        customerEmail: "prod-customer@example.test",
        productName: "Matcha Ceremonial",
        totalVnd: 1_200_000,
        depositPercent: 70,
        depositAmountVnd: 750_000,
        isPriceVerified: true,
      });

      const sent = getRecentSentEmails().find((e) => e.to === "prod-customer@example.test");
      expect(sent).toBeDefined();
      expect(sent!.html).not.toContain("Không chuyển khoản thật");
      expect(sent!.html).not.toContain("chỉ dành cho kiểm thử");
      expect(sent!.html).toContain("CB-PROD-01");
    });

    it("APP_ENV=demo: hiển thị cảnh báo kiểm thử mô phỏng rõ ràng", async () => {
      process.env.APP_ENV = "demo";
      process.env.EMAIL_MODE = "mock";

      await sendOrderCreatedEmail({
        id: "ord-demo-1",
        orderCode: "CB-DEMO-01",
        customerName: "Trần Thị B",
        customerEmail: "demo-customer@example.test",
        productName: "Matcha Ceremonial",
        totalVnd: 1_200_000,
        depositPercent: 70,
        depositAmountVnd: 750_000,
        isPriceVerified: true,
      });

      const sent = getRecentSentEmails().find((e) => e.to === "demo-customer@example.test");
      expect(sent).toBeDefined();
      expect(sent!.html).toContain("Không chuyển khoản thật");
    });
  });

  describe("Chốt chặn Go-Live 3: Exchange Rate Fallback Lock", () => {
    it("từ chối allowDemoFallback ở production, chỉ bật khi APP_ENV=demo", () => {
      expect(shouldAllowDemoFallbackRate({ NODE_ENV: "production", APP_ENV: "production" })).toBe(false);
      expect(shouldAllowDemoFallbackRate({ NODE_ENV: "production" })).toBe(false);
      expect(shouldAllowDemoFallbackRate({ NODE_ENV: "production", APP_ENV: "demo" })).toBe(true);
      expect(shouldAllowDemoFallbackRate({ NODE_ENV: "production", APP_ENV: "demo", DEMO_ALLOW_FALLBACK_RATE: "false" })).toBe(false);
    });
  });

  describe("Customer Tracking, SEO & Legal Routes", () => {
    it("có trang /dieu-khoan-dich-vu, /sitemap.ts, /robots.ts và liên kết trong Footer", () => {
      expect(fs.existsSync(path.resolve("src/app/dieu-khoan-dich-vu/page.tsx"))).toBe(true);
      expect(fs.existsSync(path.resolve("src/app/sitemap.ts"))).toBe(true);
      expect(fs.existsSync(path.resolve("src/app/robots.ts"))).toBe(true);
      const footer = fs.readFileSync(path.resolve("src/components/Footer.tsx"), "utf-8");
      expect(footer).toContain("/chinh-sach-bao-mat");
      expect(footer).toContain("/dieu-khoan-dich-vu");
    });

    it("tracking/page.tsx bỏ nhãn 4%, có link hãng vận chuyển, hỗ trợ DEPOSITED_100 và VietQR cho VN->JP", () => {
      const tracking = fs.readFileSync(path.resolve("src/app/tracking/page.tsx"), "utf-8");
      expect(tracking).not.toContain("(4%)");
      expect(tracking).toContain("DEPOSITED_100");
      expect(tracking).toContain("kuronekoyamato.co.jp");
      expect(tracking).toContain("WAREHOUSE_VN_INSPECTED");
    });
  });
});
