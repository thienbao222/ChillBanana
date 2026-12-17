import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseBankTransferMemo } from "@/features/payments/webhook";

describe("Slice 2 Unit — Bank Transfer Memo Parser & RBAC Static Guards", () => {
  it("trích xuất đúng mã đơn đặt cọc JP->VN từ nội dung chuyển khoản", () => {
    expect(parseBankTransferMemo("CHILLBANANA CB-2026-17000000-12345 chuyen khoan coc")).toEqual({
      targetType: "ORDER",
      code: "CB-2026-17000000-12345",
      phaseHint: "AUTO",
    });
  });

  it("trích xuất đúng mã đơn kèm hậu tố tất toán TT/BALANCE", () => {
    expect(parseBankTransferMemo("Thanh toan CB-2026-17000000-99999 TT dot 2")).toEqual({
      targetType: "ORDER",
      code: "CB-2026-17000000-99999",
      phaseHint: "BALANCE",
    });
    expect(parseBankTransferMemo("cb-test-abc balance")).toEqual({
      targetType: "ORDER",
      code: "CB-TEST-ABC",
      phaseHint: "BALANCE",
    });
  });

  it("trích xuất đúng mã vận đơn VN->JP (VNJP-...)", () => {
    expect(parseBankTransferMemo("Cuoc VNJP-2026-TOKYO-8891 thanh toan")).toEqual({
      targetType: "VN_JP_SHIPMENT",
      code: "VNJP-2026-TOKYO-8891",
      phaseHint: "BALANCE",
    });
  });

  it("trả null khi nội dung không chứa mã hợp lệ", () => {
    expect(parseBankTransferMemo("Chuyen tien an trua")).toBeNull();
  });

  it("mọi route requireAdmin được siết đều khai báo mảng roles tường minh", () => {
    const guardedFiles = [
      "src/app/api/orders/[id]/route.ts",
      "src/app/api/vn-jp-shipments/route.ts",
      "src/app/api/vn-jp-shipments/[id]/route.ts",
      "src/app/api/products/route.ts",
      "src/app/api/ai/vn-jp-inspect/route.ts",
      "src/app/api/analytics/chats/route.ts",
      "src/app/api/news/route.ts",
    ];
    for (const rel of guardedFiles) {
      const content = fs.readFileSync(path.resolve(rel), "utf-8");
      const bareCalls = content.match(/requireAdmin\(\s*req\s*\)/g);
      expect(bareCalls, `Route ${rel} still has requireAdmin(req) without roles`).toBeNull();
    }
  });
});
