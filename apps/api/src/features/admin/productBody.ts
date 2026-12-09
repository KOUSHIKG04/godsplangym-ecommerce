import crypto from "node:crypto";
import { categoryExists } from "../catalog/repo.ts";
import { slugify, str } from "../../lib/validation.ts";
import type { Product, ProductVariant } from "../../types.ts";

export async function readProductBody(
  body: Record<string, unknown>,
  existing?: Product,
) {
  const name = str(body?.name, 120);
  const brand = str(body?.brand, 60);
  const category = str(body?.category, 30);
  const errors: string[] = [];
  if (name.length < 3) errors.push("Name is required.");
  if (brand.length < 2) errors.push("Brand is required.");
  if (!category || !(await categoryExists(category)))
    errors.push("Choose a valid category.");
  const rawVariants = Array.isArray(body?.variants)
    ? (body.variants as Record<string, unknown>[])
    : [];
  const variants: ProductVariant[] = rawVariants.map((v, i) => ({
    id:
      str(v?.id, 40) ||
      `${slugify(name).slice(0, 12)}-${i + 1}-${crypto.randomBytes(2).toString("hex")}`,
    label: str(v?.label, 30),
    price: Math.round(Number(v?.price)),
    mrp: Math.round(Number(v?.mrp || v?.price)),
    stock: Math.max(0, Math.round(Number(v?.stock) || 0)),
  }));
  if (!variants.length) errors.push("Add at least one size / variant.");
  for (const v of variants) {
    if (!v.label) errors.push('Each variant needs a label, e.g. "1 kg".');
    if (!(v.price > 0))
      errors.push(`Variant "${v.label || "?"}" needs a price above 0.`);
    if (v.mrp < v.price) v.mrp = v.price;
  }
  const image = str(body?.image, 300) || existing?.image || "";
  if (!image) errors.push("Upload a product image.");
  const rawHighlights = Array.isArray(body?.highlights)
    ? (body.highlights as unknown[][])
    : [];
  const highlights = rawHighlights
    .map((h) => [str(h?.[0], 12), str(h?.[1], 20)])
    .filter((h) => h[0] && h[1])
    .slice(0, 3);
  const rawTags = Array.isArray(body?.tags) ? (body.tags as unknown[]) : [];
  return {
    errors,
    data: {
      name,
      brand,
      category,
      image,
      thumb: str(body?.thumb, 300) || image,
      flavor: str(body?.flavor, 60),
      description: str(body?.description, 3000),
      howToUse: str(body?.howToUse, 1000),
      badge: str(body?.badge, 20).toUpperCase(),
      heroColor:
        typeof body?.heroColor === "string" &&
        /^#[0-9a-f]{6}$/i.test(body.heroColor)
          ? body.heroColor
          : existing?.heroColor || "#1C1C1C",
      tags: rawTags.filter(
        (t): t is string =>
          typeof t === "string" &&
          ["bestseller", "featured", "new"].includes(t),
      ),
      highlights,
      nutrition: existing?.nutrition || [],
      headline: existing?.headline || name.toUpperCase().split(" ").slice(-3),
      variants,
    },
  };
}
