import { Hono } from "hono";
import type { AppEnv, Deps } from "../context.ts";
import { notFound } from "../lib/errors.ts";

/** Admin-uploaded product photos. Names are made by the API, so anything else is refused. */
export function uploadRoutes({ files }: Deps) {
  const app = new Hono<AppEnv>();
  app.get("/:file", async (c) => {
    const name = c.req.param("file");
    if (!files || !/^[\w.-]+$/.test(name)) throw notFound("File");
    const file = await files.get(name);
    if (!file) throw notFound("File");
    return c.body(file.body as Uint8Array<ArrayBuffer>, 200, {
      "content-type": file.contentType || "application/octet-stream",
      "cache-control": "public, max-age=604800, immutable",
    });
  });
  return app;
}
