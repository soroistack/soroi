import { Hono } from "hono";
import { ordersApi } from "./orders.ts";

export const app = new Hono().basePath("/api");

app.get("/health", (c) => c.json({ ok: true }));
app.route("/orders", ordersApi);
