import { api } from "@/shared/server/api";

// Used on Vercel. Anywhere else next.config.ts forwards this path to the separate API server first.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const handler = (request: Request) => api.handle(request);

export {
  handler as DELETE,
  handler as GET,
  handler as HEAD,
  handler as OPTIONS,
  handler as PATCH,
  handler as POST,
  handler as PUT,
};
