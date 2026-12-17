import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    order: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    purchaseTask: {
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    paymentTransaction: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    trackingLog: {
      create: vi.fn(),
    },
    auditLog: {
      count: vi.fn(),
      create: vi.fn(),
      findMany: vi.fn(),
    },
    orderCostLine: {
      findMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/audit", () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/mailer", () => ({
  sendOrderStatusUpdateEmail: vi.fn().mockResolvedValue(true),
  sendPaymentSuccessEmail: vi.fn().mockResolvedValue(true),
}));

import { prisma } from "@/lib/prisma";
import { sendOrderStatusUpdateEmail } from "@/lib/mailer";
import { purchasingAgent } from "@/features/ai-workspace/agents/purchasing-agent";
import { financialAuditAgent } from "@/features/ai-workspace/agents/financial-audit-agent";
import { executiveAssistantAgent } from "@/features/ai-workspace/agents/executive-assistant-agent";
import { agentOrchestrator } from "@/features/ai-workspace/services/agent-orchestrator";

describe("Slice 4 — AI Agent Workspace Core Alignment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("PurchasingAgent giữ Order.status = PURCHASING_JP (không gán 'PURCHASED') và nhận DEPOSITED_100", async () => {
    let orderUpdateData: Record<string, unknown> = {};
    vi.mocked(prisma.order.findUnique).mockResolvedValueOnce({
      id: "ord-jp-100",
      orderCode: "CB-AI-100",
      status: "PURCHASING_JP",
      paymentStatus: "DEPOSITED_100",
      isPriceVerified: true,
      isSandbox: false,
      originalUrl: "https://www.amazon.co.jp/dp/B08N5WRWNW",
      priceJpy: 3000,
      purchaseTask: null,
    } as any);

    vi.mocked(prisma.order.update).mockImplementationOnce(async (args: any) => {
      orderUpdateData = args.data;
      return { id: "ord-jp-100", status: "PURCHASING_JP" } as any;
    });
    vi.mocked(prisma.purchaseTask.create).mockResolvedValueOnce({ id: "pt-1", status: "PURCHASED" } as any);
    vi.mocked(prisma.trackingLog.create).mockResolvedValueOnce({} as any);
    vi.mocked(prisma.$transaction).mockImplementationOnce((ops: any) =>
      Array.isArray(ops) ? Promise.all(ops) : ops(prisma)
    );

    const res = await purchasingAgent.executeAutoPurchase("ord-jp-100");
    expect(res.success).toBe(true);
    expect(orderUpdateData.status).toBe("PURCHASING_JP");
    expect(orderUpdateData.status).not.toBe("PURCHASED");
    expect(vi.mocked(prisma.trackingLog.create)).toHaveBeenCalledTimes(1);
  });

  it("FinancialAuditAgent kiểm tra mức cọc theo baseOrderCostVnd (không đánh nhầm tổng có ship) và chặn tất toán trước WAREHOUSE_VN", async () => {
    // 70% của (1.700.000 + 102.000 = 1.802.000) = 1.261.400, totalVnd = 1.894.500 (kèm 92.500 ship)
    const check = financialAuditAgent.verifyDepositTier(1_894_500, 1_261_400, 1_802_000);
    expect(check.isCompliant).toBe(true);

    vi.mocked(prisma.order.findUnique).mockResolvedValueOnce({
      id: "ord-early",
      orderCode: "CB-EARLY",
      status: "PURCHASING_JP",
      paymentStatus: "DEPOSITED_70",
      totalVnd: 2_000_000,
      depositAmountVnd: 1_260_000,
      depositPercent: 70,
      weightKg: 1.0,
      fulfillmentOrigin: "JP",
      paymentTransactions: [],
    } as any);

    const earlyRes = await financialAuditAgent.settleWarehouseVnBalance("ord-early");
    expect(earlyRes.success).toBe(false);
    expect(earlyRes.summary).toContain("WAREHOUSE_VN");
  });

  it("ExecutiveAssistantAgent dùng status 'PURCHASING_JP', số depositPaid thật và gửi email nhắc khi dispatch", async () => {
    vi.mocked(prisma.order.count)
      .mockResolvedValueOnce(12) // pendingDeposit
      .mockResolvedValueOnce(7)  // PURCHASING_JP
      .mockResolvedValueOnce(4)  // WAREHOUSE_JP
      .mockResolvedValueOnce(3)  // IN_TRANSIT_AIR
      .mockResolvedValueOnce(2)  // WAREHOUSE_VN
      .mockResolvedValueOnce(5)  // LOCAL_DELIVERY
      .mockResolvedValueOnce(40) // COMPLETED
      .mockResolvedValueOnce(1)  // stagnant > 48h
      .mockResolvedValueOnce(25) // real depositPaid
      .mockResolvedValueOnce(2); // unpaid at warehouseVn

    const scorecard = await executiveAssistantAgent.generateOperationsScorecard();
    expect(scorecard.pipelineCounts.depositPaid).toBe(25);
    expect(scorecard.pipelineCounts.purchasingQueue).toBe(7);

    const countQueries = vi.mocked(prisma.order.count).mock.calls.map((c) => JSON.stringify(c[0]));
    expect(countQueries.some((q) => q.includes('"PURCHASED"'))).toBe(false);
    expect(countQueries.some((q) => q.includes('"PURCHASING_JP"'))).toBe(true);

    vi.mocked(prisma.order.findMany).mockResolvedValueOnce([
      {
        id: "o1",
        orderCode: "CB-REMIND",
        customerName: "An",
        customerEmail: "an@example.test",
        status: "PENDING_DEPOSIT",
        depositAmountVnd: 700_000,
      },
    ] as any);

    const dispatch = await executiveAssistantAgent.dispatchAction("DISPATCH_DEPOSIT_REMINDERS");
    expect(dispatch.success).toBe(true);
    expect(sendOrderStatusUpdateEmail).toHaveBeenCalledTimes(1);
  });

  it("AgentOrchestrator đọc số liệu tác vụ thực tế từ Prisma thay vì số tĩnh", async () => {
    vi.mocked(prisma.auditLog.count).mockResolvedValue(42);
    vi.mocked(prisma.purchaseTask.count).mockResolvedValue(15);

    const roster = await agentOrchestrator.getAgentRosterWithTelemetry();
    expect(roster).toHaveLength(4);
    expect(vi.mocked(prisma.auditLog.count)).toHaveBeenCalled();
  });
});
