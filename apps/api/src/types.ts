export interface Category {
  id: string;
  name: string;
  tagline: string;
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
  type: 'percent' | 'flat';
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

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  password: string;
  addresses: Address[];
  wishlist: string[];
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  addresses: Address[];
  wishlist: string[];
}

export type OrderStatus = 'pending_payment' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentMethod = 'online' | 'cod';
export type PaymentStatus = 'due_on_delivery' | 'awaiting' | 'paid' | 'failed' | 'refund_initiated';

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

export interface OrderHistoryEntry {
  status: OrderStatus;
  at: string;
  note?: string;
}

export interface Order {
  id: string;
  number: string;
  accessKey: string;
  userId: string | null;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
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

export type OrderView = Omit<Order, 'accessKey'>;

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

export interface UploadData {
  buf: Buffer;
  contentType?: string;
}

export interface QuoteLine extends OrderItem {
  stock: number;
}

export interface QuoteError {
  productId: unknown;
  variantId: unknown;
  error: string;
}

export interface QuoteResult {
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
