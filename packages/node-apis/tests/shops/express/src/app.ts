import express, { type ErrorRequestHandler } from "express";
import { ordersRouter } from "./orders.ts";
import { requireKey } from "./sign-in.ts";
import { ShopError } from "./errors.ts";

const onError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ShopError) {
    res.status(error.status).json({ message: error.message });
    return;
  }
  res.status(500).json({ message: "Something went wrong." });
};

export const app = express();
app.use(express.json());
app.get("/health", (_req, res) => {
  res.json({ ok: true });
});
app.use("/api/orders", requireKey, ordersRouter);
app.use(onError);
