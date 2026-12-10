// Request bodies, checked by the API and by the web forms with the same rules and messages.
import { z } from "zod";
import { ORDER_STATUSES, PAYMENT_METHODS, PRODUCT_TAGS } from "./constants.ts";
import { EMAIL_RE, normalizePhone, PHONE_RE, PIN_RE } from "./phone.ts";

const text = (max: number) => z.string().trim().max(max);
/** An optional field: a blank string counts as not given. */
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const phone = (message: string) =>
  z.string().trim().transform(normalizePhone).pipe(z.string().regex(PHONE_RE, message));
const email = (message: string) =>
  z.string().trim().toLowerCase().max(120).regex(EMAIL_RE, message);
const password = z.string().min(8, "Password must be at least 8 characters.").max(200);

// ---------- accounts ----------
export const registerSchema = z.object({
  name: text(80).min(2, "Please enter your name."),
  phone: phone("Enter a 10-digit Indian mobile number."),
  password,
});
export type RegisterInput = z.input<typeof registerSchema>;

/** Customers log in with their mobile number; the admin (and older accounts) with an email. */
export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .max(120)
    .min(1, "Enter your mobile number.")
    .transform((value) => normalizePhone(value.toLowerCase())),
  password: z.string().min(1, "Enter your password.").max(200),
});
export type LoginInput = z.input<typeof loginSchema>;

export const profileSchema = z.object({
  name: z.preprocess(blankToUndefined, text(80).min(2, "Please enter your name.").optional()),
  phone: z.preprocess(blankToUndefined, phone("Enter a 10-digit Indian mobile number.").optional()),
});
export type ProfileInput = z.input<typeof profileSchema>;

export const wishlistSchema = z.object({
  items: z.array(z.string().max(60)).max(100),
});

// ---------- catalogue ----------
export const reviewSchema = z.object({
  rating: z.coerce
    .number()
    .transform(Math.round)
    .pipe(
      z
        .number()
        .min(1, "Choose a rating from 1 to 5 stars.")
        .max(5, "Choose a rating from 1 to 5 stars."),
    ),
  text: text(1000).min(10, "Please write at least 10 characters."),
  city: text(60).default(""),
});
export type ReviewInput = z.input<typeof reviewSchema>;

export const productListQuery = z.object({
  category: text(40).optional(),
  brand: text(60).optional(),
  q: text(100).optional(),
  tag: text(30).optional(),
  sort: text(30).default("featured"),
  min: z.coerce.number().optional(),
  max: z.coerce.number().optional(),
});

// ---------- marketing ----------
export const newsletterSchema = z.object({
  email: email("Please enter a valid email address."),
});
export type NewsletterInput = z.input<typeof newsletterSchema>;

export const contactSchema = z.object({
  name: text(80).min(2, "Please enter your name."),
  email: email("Please enter a valid email address."),
  message: text(2000).min(10, "Please write a message of at least 10 characters."),
});
export type ContactInput = z.input<typeof contactSchema>;

// ---------- cart and orders ----------
export const cartItemSchema = z.object({
  productId: z.string().max(60),
  variantId: z.string().max(60),
  qty: z.coerce.number(),
});

export const quoteSchema = z.object({
  items: z.array(cartItemSchema).max(50).default([]),
  coupon: z.preprocess(blankToUndefined, text(30).optional()),
});

export const addressSchema = z.object({
  line1: text(160).min(5, "Enter your house / street address."),
  line2: text(160).default(""),
  city: text(60).min(2, "Enter your city."),
  state: text(60).min(2, "Select your state."),
  pincode: z.string().trim().regex(PIN_RE, "Enter a valid 6-digit PIN code."),
});
export type AddressInput = z.input<typeof addressSchema>;

export const customerSchema = z.object({
  name: text(80).min(2, "Enter your full name."),
  email: email("Enter a valid email."),
  phone: phone("Enter a 10-digit mobile number."),
});

export const checkoutSchema = z.object({
  customer: customerSchema,
  address: addressSchema,
  items: z.array(cartItemSchema).max(50).default([]),
  coupon: z.preprocess(blankToUndefined, text(30).optional()),
  paymentMethod: z.enum(PAYMENT_METHODS, "Choose a payment method."),
});
export type CheckoutInput = z.input<typeof checkoutSchema>;

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1, "Payment details are missing.").max(64),
  razorpay_payment_id: z.string().min(1, "Payment details are missing.").max(64),
  razorpay_signature: z.string().min(1, "Payment details are missing.").max(128),
});

export const trackQuery = z.object({
  order: text(30).min(1, "Enter your order number.").toUpperCase(),
  phone: phone("Enter the 10-digit mobile number used for the order."),
});
export type TrackInput = z.input<typeof trackQuery>;

// ---------- admin ----------
export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, "Unknown status."),
});

const money = z.coerce.number().transform(Math.round);

export const variantInputSchema = z.object({
  id: z.preprocess(blankToUndefined, text(40).optional()),
  label: text(30).min(1, 'Each variant needs a label, e.g. "1 kg".'),
  price: money.pipe(z.number().positive("Each variant needs a price above 0.")),
  mrp: z.preprocess(blankToUndefined, money.optional()),
  stock: z.preprocess(blankToUndefined, money.pipe(z.number().min(0)).default(0)),
});

export const productInputSchema = z.object({
  name: text(120).min(3, "Name is required."),
  brand: text(60).min(2, "Brand is required."),
  category: text(30).min(1, "Choose a valid category."),
  variants: z.array(variantInputSchema).min(1, "Add at least one size / variant.").max(20),
  image: text(300).default(""),
  thumb: text(300).default(""),
  flavor: text(60).default(""),
  description: text(3000).default(""),
  howToUse: text(1000).default(""),
  badge: text(20).toUpperCase().default(""),
  heroColor: z.preprocess(
    blankToUndefined,
    z
      .string()
      .regex(/^#[0-9a-f]{6}$/i, "Use a colour like #1C1C1C.")
      .optional(),
  ),
  tags: z.array(z.enum(PRODUCT_TAGS)).max(3).default([]),
  highlights: z
    .array(z.tuple([text(12), text(20)]))
    .max(3)
    .default([]),
  active: z.boolean().default(true),
});
export type ProductInput = z.input<typeof productInputSchema>;

export const uploadSchema = z.object({
  dataUrl: z
    .string()
    .max(6_000_000, "Image must be under 4 MB.")
    .regex(
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
      "Upload a PNG, JPG or WebP image.",
    ),
});
