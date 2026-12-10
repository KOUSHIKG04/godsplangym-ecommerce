// The API's types live in @gods-plan/shared, so the web app and the API cannot drift apart.
import type { ProductVariant, ProductView } from "@gods-plan/shared";

export type {
  Address,
  CartItem,
  CartQuote,
  Category,
  Order,
  OrderHistoryEntry,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductVariant,
  QuoteError,
  QuoteLine,
  Review,
  TrackedOrder,
} from "@gods-plan/shared";
export type { ProductView as Product, PublicUser as User } from "@gods-plan/shared";

export interface ProductListing {
  key: string;
  product: ProductView;
  variant: ProductVariant;
}
