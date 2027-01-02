import type { NextFunction, Request, Response } from "express";

// private remark: the key of the old shop still works
export function requireKey(req: Request, res: Response, next: NextFunction) {
  if (req.get("x-shop-key") !== process.env.SHOP_KEY) {
    res.status(401).json({ message: "Wrong key." });
    return;
  }
  next();
}
