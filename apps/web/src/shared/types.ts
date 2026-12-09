export interface Category {
  id: string;
  name: string;
  tagline: string;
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
  rating: number;
  reviewCount: number;
  minPrice: number;
  inStock: boolean;
  active?: boolean;
}

export interface ProductListing {
  key: string;
  product: Product;
  variant: ProductVariant;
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
  addresses: Address[];
  wishlist: string[];
}

export interface CartItem {
  productId: string;
  variantId: string;
  qty: number;
}

export interface QuoteLine {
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
  discount: number;
  shipping: number;
  total: number;
  coupon: { code: string; description: string } | null;
  couponError: string | null;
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
  userId: string | null;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  address?: Address;
  city?: string;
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
