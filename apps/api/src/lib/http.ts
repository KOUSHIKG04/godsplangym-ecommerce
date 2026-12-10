import type { Context } from "hono";
import type { z } from "zod";
import { AppError, badRequest } from "./errors.ts";

function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join(".") || "form"] ??= issue.message;
  const first = Object.values(fields)[0] ?? "Please check the highlighted fields.";
  // One problem reads best as itself; several point at the form.
  const message = Object.keys(fields).length === 1 ? first : "Please fix the highlighted fields.";
  throw new AppError(422, "validation_failed", message, { fields });
}

export async function readBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  // Plain cross-site HTML forms cannot send JSON, so this forces a CORS preflight.
  if (!c.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new AppError(415, "unsupported_media_type", "Send the request body as JSON.");
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw badRequest("The request body is not valid JSON.");
  }
  return parse(schema, body);
}

export function readQuery<T extends z.ZodType>(c: Context, schema: T): z.output<T> {
  const entries = Object.entries(c.req.query()).filter(([, value]) => value !== "");
  return parse(schema, Object.fromEntries(entries));
}

/** A path parameter such as an id or slug. Hono has already decoded it. */
export function readParam(c: Context, name: string): string {
  return (c.req.param(name) ?? "").slice(0, 120);
}
