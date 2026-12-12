/**
 * Server Entry Point
 */
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./env.js";
import { api } from "./routes.js";
const __dirname = fileURLToPath(new URL('.', import.meta.url));
const app = new Hono();
app.get("/api/health", (c) => c.json({ ok: true }));
app.route("/api", api);
const webDist = path.resolve(path.join(__dirname, "../../web/dist"));
if (fs.existsSync(webDist)) {
  app.use("", serveStatic({ root: "web/dist" }));
}
const server = serve({
  fetch: app.fetch,
  port: env.port,
}, (info) => { console.log("[grokbot] server on http://localhost:" + info.port); });