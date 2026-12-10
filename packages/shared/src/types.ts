// What the API sends back. Money is whole rupees, times are ISO strings.
import type { OrderStatus, PaymentMethod, PaymentStatus, Role } from "./constants.ts";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    /** Field path (such as "address.pincode") to the message for that field. */
    fields?: Record<string, string>;
    requestId?: string;
  };
}

export interface Category {
  id: string;
  name: string;
  tagline: string;
  /** Number of active products, on /api/categories. */
  count?: number;
}

export interface ProductVariant {
  id: string;
  label: string;
  price: number;
  mrp: number;
  stock: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  image: string;
  thumb?: string;
  heroColor?: string;
  headline?: string[];
  flavor?: string;
  tags?: string[];
  badge?: string;
  description?: string;
  highlights?: string[][];
  nutrition?: string[][];
  howToUse?: string;
  variants: ProductVariant[];
  active?: boolean;
  createdAt?: string;
}

/** A product as listed: with its rating, lowest price and stock flag. */
export interface ProductView extends Product {
  rating: number;
  reviewCount: number;
  minPrice: number;
  inStock: boolean;
}

export interface Review {
  id: string;
  productId: string;
  userId?: string;
  name: string;
  city: string;
  rating: number;
  text: string;
  verified: boolean;
  createdAt: string;
}

export interface Coupon {
  code: string;
  type: "percent" | "flat";
  value: number;
  minSubtotal: number;
  maxDiscount?: number;
  description: string;
}

export interface Address {
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}

/** The signed-in account as the browser sees it. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  addresses: Address[];
  wishlist: string[];
}

export interface CartItem {
  productId: string;
  variantId: string;
  qty: number;
}

export interface OrderItem {
  productId: string;
  variantId: string;
  name: string;
  brand: string;
  variant: string;
  flavor?: string;
  image: string;
  slug: string;
  price: number;
  mrp: number;
  qty: number;
  lineTotal: number;
}

export interface QuoteLine extends OrderItem {
  stock: number;
}

export interface QuoteError {
  productId?: string;
  variantId?: string;
  error: string;
}

export interface CartQuote {
  lines: QuoteLine[];
  errors: QuoteError[];
  subtotal: number;
  savings: number;
  coupon: { code: string; description: string } | null;
  couponError: string | null;
  discount: number;
  shipping: number;
  total: number;
}

export interface OrderHistoryEntry {
  status: OrderStatus;
  at: string;
  note?: string;
}

/** An order as its owner, the admin or a holder of its access key sees it. */
export interface Order {
  id: string;
  number: string;
  userId: string | null;
  customer: { name: string; email: string; phone: string };
  address: Address;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  coupon: string | null;
  shipping: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef?: string;
  status: OrderStatus;
  history: OrderHistoryEntry[];
  createdAt: string;
}

/** What /api/track shows to anyone with the order number and phone: no contact details. */
export type TrackedOrder = Omit<Order, "customer" | "address" | "userId"> & { city: string };

export interface PlacedOrder {
  order: Order;
  /** Lets a guest open and pay for this order later. */
  accessKey: string;
}

export interface RazorpayCheckout {
  keyId: string;
  razorpayOrderId: string;
  /** In paise. */
  amount: number;
  currency: "INR";
  orderNumber: string;
  /** Seconds the payment window may stay open. */
  timeout: number;
  prefill: { name: string; email: string; contact: string };
}

export interface AdminStats {
  revenue: number;
  orders: number;
  openOrders: number;
  customers: number;
  subscribers: number;
  products: number;
  lowStock: { productId: string; name: string; variant: string; stock: number }[];
  recent: Order[];
}

export interface Subscriber {
  email: string;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}
