import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Slice 5 — Admin Portal UI↔API Wiring", () => {
  it("OrderManagementTab nối hàng đợi 4h, sổ chi phí /api/admin/orders/[id]/costs, nút tất toán kho VN và hỗ trợ DEPOSITED_100", () => {
    const orderTab = fs.readFileSync(
      path.resolve("src/app/admin/components/OrderManagementTab.tsx"),
      "utf-8"
    );
    const costsModal = fs.readFileSync(
      path.resolve("src/app/admin/components/OrderCostsModal.tsx"),
      "utf-8"
    );
    const queueModal = fs.readFileSync(
      path.resolve("src/app/admin/components/QuoteQueueModal.tsx"),
      "utf-8"
    );
    expect(orderTab).toContain("OrderCostsModal");
    expect(orderTab).toContain("QuoteQueueModal");
    expect(queueModal).toContain("/api/admin/orders/quote-queue");
    expect(queueModal).toContain("/verify-quote");
    expect(costsModal).toContain("/costs");
    expect(orderTab).toContain("Ghi nhận tất toán");
    expect(orderTab).toContain("DEPOSITED_100");
    expect(orderTab).not.toContain("chưa tự chuyển");
  });

  it("AdminPurchaseTasksTab modal Hoàn tất mua cho phép nhập actualPriceJpy, fxRate, receiptUrl và hỗ trợ DEPOSITED_100", () => {
    const content = fs.readFileSync(
      path.resolve("src/features/purchasing/AdminPurchaseTasksTab.tsx"),
      "utf-8"
    );
    expect(content).toContain("actualPriceJpy");
    expect(content).toContain("fxRate");
    expect(content).toContain("receiptUrl");
    expect(content).toContain("DEPOSITED_100");
  });

  it("ReportsTab hiển thị KPI V2, nút Xuất CSV (/api/admin/reports/export) và Chốt kỳ kế toán (/api/admin/finance/close-period)", () => {
    const content = fs.readFileSync(
      path.resolve("src/app/admin/components/ReportsTab.tsx"),
      "utf-8"
    );
    expect(content).toContain("doanhThuDichVu");
    expect(content).toContain("tienThucThu");
    expect(content).toContain("chiPhiThuc");
    expect(content).toContain("loiNhuanGop");
    expect(content).toContain("/api/admin/reports/export");
    expect(content).toContain("/api/admin/finance/close-period");
  });
});
