import { createServerless } from "gods-plan-api/serverless";

/** One API per running instance, shared by the routes in app/api and app/uploads (Vercel only). */
export const api = createServerless(process.env);
