export type OrderStatus =
  | "PENDING_DEPOSIT"  // Chờ đặt cọc
  | "PURCHASING_JP"    // Đang mua tại Nhật
  | "WAREHOUSE_JP"     // Đã về kho Tokyo/Osaka
  | "IN_TRANSIT_AIR"   // Đang vận chuyển quốc tế JP -> VN
  | "WAREHOUSE_VN"     // Đã về kho Hà Nội / TP.HCM
  | "LOCAL_DELIVERY"   // Đang giao hàng nội địa
  | "COMPLETED"        // Giao hàng thành công
  | "CANCELLED";       // Đã hủy đơn hàng

export type PaymentStatus = "UNPAID" | "DEPOSITED_50" | "DEPOSITED_70" | "DEPOSITED_100" | "PAID_100" | "PENDING_RECONCILE" | "REFUNDED";
export type PaymentMethod = "VIETQR" | "VNPAY" | "MOMO" | "COD";
export type AIPersonality = "omotenashi" | "vietnamese";

export interface ProductCategory {
  id: string;
  name: string;
  icon: string;
  description: string;
  badge: string;
}

export interface CuratedProduct {
  id: string;
  name: string;
  slug: string;
  category: "cosmetics" | "health" | "gadgets" | "anime";
  categoryName: string;
  priceJpy: number;
  priceVnd: number;
  weightKg: number;
  imageUrl: string;
  description: string;
  originalStore: string;
  stockSlots: number;
  isHot: boolean;
  featuredNote?: string;
  voltageNote?: string;
  fulfillmentOrigin?: "JP" | "VN";
}

export interface NewsItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  categoryName: string;
  excerpt: string;
  content: string;
  coverImage: string;
  readTime: string;
  publishedAt: string;
}

export interface PriceCalculationResult {
  priceJpy: number;
  exchangeRate: number;
  productPriceVnd: number;
  serviceFeeVnd: number;
  shippingFeeVnd: number;
  weightKg: number;
  totalVnd: number;
  deposit50Vnd: number;
  isUnderMinOrder: boolean;
  minOrderDiffVnd: number;
  canGroupBuy: boolean;
  fulfillmentOrigin?: "JP" | "VN";
}

export interface TrackingStep {
  status: OrderStatus;
  title: string;
  description: string;
  location: string;
  date?: string;
  isDone: boolean;
  isCurrent: boolean;
}

export interface ChatSessionRecord {
  id: string;
  sessionId: string;
  personality: AIPersonality;
  topic?: string;
  detectedKeywords?: string[];
  sentiment?: string;
  messageCount: number;
  lastMessage: string;
  createdAt: string;
  updatedAt: string;
  messages?: {
    id: string;
    role: "user" | "assistant";
    content: string;
    createdAt: string;
  }[];
}

export interface TrendAnalytics {
  totalChats: number;
  totalMessages: number;
  topKeywords: { keyword: string; count: number; category: string }[];
  categoryBreakdown: { category: string; count: number; percentage: number }[];
  recentSessions: ChatSessionRecord[];
}

export interface AdminAuthSession {
  isAuthenticated: boolean;
  username: string;
  name: string;
  role: string;
}

export interface StoredOrder {
  id: string;
  orderCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  originalUrl: string;
  productName: string;
  category: string;
  priceJpy: number;
  weightKg: number;
  exchangeRate: number;
  productPriceVnd: number;
  serviceFeeVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  depositAmountVnd: number;
  depositPercent: 50 | 70 | 100;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  fulfillmentOrigin?: "JP" | "VN";
  isGroupBuy: boolean;
  groupBuyCode?: string;
  status: OrderStatus;
  jpDomesticTrack?: string;
  vnDomesticTrack?: string;
  customerNote?: string;
  adminNote?: string;
  trackingLogs: {
    id: string;
    status: OrderStatus;
    title: string;
    description: string;
    location: string;
    createdAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
  isPriceVerified?: boolean;
  reservationExpiresAt?: string | null;
  canCancel?: boolean;
  items?: {
    id: string;
    itemType: string;
    productName: string;
    quantity: number;
    priceJpy: number;
    weightKg?: number | null;
    product?: {
      name?: string | null;
      imageUrl?: string | null;
      originalStore?: string | null;
    } | null;
  }[];
  orderItems?: any[];
}

export type Order = StoredOrder;
