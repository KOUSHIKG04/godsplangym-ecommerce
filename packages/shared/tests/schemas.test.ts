import { describe, expect, test } from "bun:test";
import {
  checkoutSchema,
  inr,
  loginSchema,
  normalizePhone,
  productInputSchema,
  profileSchema,
  registerSchema,
  reviewSchema,
  toPaise,
} from "../src/index.ts";

const fields = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.error?.issues.map((issue) => issue.path.join(".")) ?? [];

describe("phone numbers", () => {
  test("+91, spaces and dashes are removed", () => {
    expect(normalizePhone("+91 98450 12345")).toBe("9845012345");
    expect(normalizePhone("91-9845012345")).toBe("9845012345");
    expect(normalizePhone("9845012345")).toBe("9845012345");
  });

  test("sign-up accepts a formatted number and stores the 10 digits", () => {
    const parsed = registerSchema.parse({
      name: " Ravi ",
      phone: "+91 98450 12345",
      password: "password123",
    });
    expect(parsed).toEqual({ name: "Ravi", phone: "9845012345", password: "password123" });
  });

  test("a landline or short number is refused", () => {
    expect(
      registerSchema.safeParse({ name: "Ravi", phone: "0821234567", password: "password123" })
        .success,
    ).toBe(false);
  });

  test("login lower-cases an email and normalises a phone", () => {
    expect(loginSchema.parse({ identifier: "Admin@Store.IN", password: "x" }).identifier).toBe(
      "admin@store.in",
    );
    expect(loginSchema.parse({ identifier: "+91 98450 12345", password: "x" }).identifier).toBe(
      "9845012345",
    );
  });
});

describe("checkout", () => {
  const valid = {
    customer: { name: "Ravi Kumar", email: "RAVI@example.com", phone: "9845012345" },
    address: { line1: "12 MG Road", city: "Shivamogga", state: "Karnataka", pincode: "577201" },
    items: [{ productId: "p-1", variantId: "v-1", qty: 1 }],
    paymentMethod: "online",
  };

  test("a complete form passes and the email is lower-cased", () => {
    const parsed = checkoutSchema.parse(valid);
    expect(parsed.customer.email).toBe("ravi@example.com");
    expect(parsed.address.line2).toBe("");
  });

  test("errors point at the field that is wrong", () => {
    const result = checkoutSchema.safeParse({
      ...valid,
      address: { ...valid.address, pincode: "12" },
      paymentMethod: "cheque",
    });
    expect(fields(result).sort()).toEqual(["address.pincode", "paymentMethod"]);
  });
});

test("a profile update ignores blank fields", () => {
  expect(profileSchema.parse({ name: "", phone: "  " })).toEqual({
    name: undefined,
    phone: undefined,
  });
});

test("review ratings are rounded and must be 1 to 5", () => {
  expect(reviewSchema.parse({ rating: "4.6", text: "Mixes well, tastes good." }).rating).toBe(5);
  expect(reviewSchema.safeParse({ rating: 0, text: "Mixes well, tastes good." }).success).toBe(
    false,
  );
});

test("a product needs at least one size with a price", () => {
  const result = productInputSchema.safeParse({
    name: "Whey",
    brand: "GNC",
    category: "protein",
    variants: [],
  });
  expect(fields(result)).toContain("variants");
  const ok = productInputSchema.parse({
    name: "Whey Isolate",
    brand: "GNC",
    category: "protein",
    badge: "new",
    variants: [{ label: "1 kg", price: "1999.4" }],
  });
  expect(ok.badge).toBe("NEW");
  expect(ok.variants[0]).toEqual({
    id: undefined,
    label: "1 kg",
    price: 1999,
    mrp: undefined,
    stock: 0,
  });
});

test("money helpers", () => {
  expect(inr(1799)).toBe("₹1,799");
  expect(inr(129999)).toBe("₹1,29,999");
  expect(toPaise(1878)).toBe(187800);
});
