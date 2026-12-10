import type { ContentfulStatusCode } from "hono/utils/http-status";

export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
    readonly extra: { fields?: Record<string, string>; retryAfter?: number } = {},
  ) {
    super(message);
  }
}

export const badRequest = (message: string, fields?: Record<string, string>) =>
  new AppError(400, "bad_request", message, { fields });
export const unauthorized = (message = "Please log in to continue.") =>
  new AppError(401, "unauthorized", message);
export const forbidden = (message = "You do not have access to this.") =>
  new AppError(403, "forbidden", message);
export const notFound = (what = "Record") => new AppError(404, "not_found", `${what} not found.`);
export const conflict = (message: string, fields?: Record<string, string>) =>
  new AppError(409, "conflict", message, { fields });
export const unavailable = (message: string) => new AppError(503, "unavailable", message);
export const tooMany = (retryAfter?: number) =>
  new AppError(429, "rate_limited", "Too many attempts. Please wait a few minutes and try again.", {
    retryAfter,
  });

/** Turns the database errors a user can cause into clear messages; everything else stays a 500. */
export function fromDatabaseError(error: unknown): AppError | null {
  if (!(error instanceof Error) || !("code" in error)) return null;
  switch (error.code) {
    case "23505":
      return conflict("This was already saved. Refresh and try again.");
    case "23503":
      return badRequest("A linked record no longer exists.");
    case "55P03":
    case "57014":
    case "CONNECT_TIMEOUT":
    case "CONNECTION_DESTROYED":
    case "QUERY_TIMEOUT":
    case "CONNECTION_CLOSED":
    case "ECONNREFUSED":
      return unavailable("The store is busy. Please try again.");
    default:
      return null;
  }
}
