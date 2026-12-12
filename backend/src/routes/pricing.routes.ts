import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";

const router = Router();

router.post("/exchange-rates", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { sourceCurrency, targetCurrency, rate, effectiveAt } = req.body;
    const numericRate = Number(rate);
    if (
      typeof sourceCurrency !== "string" ||
      !sourceCurrency.trim() ||
      typeof targetCurrency !== "string" ||
      !targetCurrency.trim() ||
      !Number.isFinite(numericRate) ||
      numericRate <= 0
    ) {
      res.status(400).json({
        success: false,
        message: "Source, target currency and a positive exchange rate are required",
      });
      return;
    }

    const effectiveDate = effectiveAt ? new Date(effectiveAt) : new Date();
    if (Number.isNaN(effectiveDate.getTime())) {
      res.status(400).json({ success: false, message: "Effective date is invalid" });
      return;
    }

    const allRates = await db.orm.public.ExchangeRate
      .where({
        sourceCurrency: sourceCurrency.trim().toUpperCase(),
        targetCurrency: targetCurrency.trim().toUpperCase(),
      })
      .all();
    for (const current of allRates) {
      if (current.isActive) {
        await db.orm.public.ExchangeRate
          .where({ id: current.id })
          .update({ isActive: false });
      }
    }

    const created = await db.orm.public.ExchangeRate.create({
      sourceCurrency: sourceCurrency.trim().toUpperCase(),
      targetCurrency: targetCurrency.trim().toUpperCase(),
      rate: numericRate.toFixed(6),
      effectiveAt: effectiveDate,
      isActive: true,
    });
    res.status(201).json({
      success: true,
      message: "Exchange rate created",
      data: created,
    });
  } catch (error) {
    console.error("Create exchange rate error:", error);
    res.status(500).json({ success: false, message: "Failed to create exchange rate" });
  }
});

router.get("/exchange-rates", async (_req, res) => {
  try {
    const rates = await db.orm.public.ExchangeRate.limit(100).all();
    res.json({ success: true, message: "Exchange rates fetched", data: rates });
  } catch (error) {
    console.error("Fetch exchange rates error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch exchange rates" });
  }
});

router.post("/price-lists", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { name, code, currency, isActive, startAt, endAt } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof code !== "string" ||
      !code.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Price-list name and code are required",
      });
      return;
    }
    const priceList = await db.orm.public.PriceList.create({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      currency: typeof currency === "string" ? currency.trim().toUpperCase() : "NGN",
      isActive: typeof isActive === "boolean" ? isActive : true,
      startAt: startAt ? new Date(startAt) : null,
      endAt: endAt ? new Date(endAt) : null,
    });
    res.status(201).json({
      success: true,
      message: "Price list created",
      data: priceList,
    });
  } catch (error) {
    console.error("Create price list error:", error);
    res.status(500).json({ success: false, message: "Failed to create price list" });
  }
});

router.post("/price-lists/:id/items", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { productId, price, minimumQty } = req.body;
    const numericPrice = Number(price);
    const qty = Number.isInteger(minimumQty) && minimumQty > 0 ? minimumQty : 1;
    if (!productId || !Number.isFinite(numericPrice) || numericPrice < 0) {
      res.status(400).json({
        success: false,
        message: "Product and a valid non-negative price are required",
      });
      return;
    }
    const item = await db.orm.public.PriceListItem.create({
      priceListId: req.params.id,
      productId,
      price: numericPrice.toFixed(2),
      minimumQty: qty,
    });
    res.status(201).json({
      success: true,
      message: "Price-list item created",
      data: item,
    });
  } catch (error) {
    console.error("Create price-list item error:", error);
    res.status(500).json({ success: false, message: "Failed to create price-list item" });
  }
});

router.post("/promotions", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const {
      name,
      code,
      type,
      value,
      minimumAmount,
      usageLimit,
      startAt,
      endAt,
      isActive,
    } = req.body;
    const numericValue = Number(value);
    if (
      typeof name !== "string" ||
      !name.trim() ||
      !Number.isFinite(numericValue) ||
      numericValue < 0 ||
      !["PERCENTAGE", "FIXED"].includes(type)
    ) {
      res.status(400).json({
        success: false,
        message: "Promotion name, valid value and PERCENTAGE/FIXED type are required",
      });
      return;
    }
    if (type === "PERCENTAGE" && numericValue > 100) {
      res.status(400).json({
        success: false,
        message: "Percentage promotion cannot exceed 100",
      });
      return;
    }
    if (usageLimit !== undefined && (!Number.isInteger(usageLimit) || usageLimit <= 0)) {
      res.status(400).json({
        success: false,
        message: "Usage limit must be a positive integer",
      });
      return;
    }

    const promotion = await db.orm.public.Promotion.create({
      name: name.trim(),
      code: typeof code === "string" && code.trim() ? code.trim().toUpperCase() : null,
      type,
      value: numericValue.toFixed(2),
      minimumAmount:
        minimumAmount === undefined
          ? null
          : Number(minimumAmount).toFixed(2),
      usageLimit: usageLimit ?? null,
      usedCount: 0,
      startAt: startAt ? new Date(startAt) : null,
      endAt: endAt ? new Date(endAt) : null,
      isActive: typeof isActive === "boolean" ? isActive : true,
    });
    res.status(201).json({
      success: true,
      message: "Promotion created",
      data: promotion,
    });
  } catch (error) {
    console.error("Create promotion error:", error);
    res.status(500).json({ success: false, message: "Failed to create promotion" });
  }
});

router.post("/promotions/validate", async (req, res) => {
  try {
    const code = typeof req.body.code === "string"
      ? req.body.code.trim().toUpperCase()
      : "";
    const amount = Number(req.body.amount);
    if (!code || !Number.isFinite(amount) || amount < 0) {
      res.status(400).json({
        success: false,
        message: "Promotion code and a valid amount are required",
      });
      return;
    }

    const promotion = await db.orm.public.Promotion
      .where({ code })
      .first();
    if (!promotion) {
      res.status(404).json({ success: false, message: "Promotion code not found" });
      return;
    }
    const now = Date.now();
    if (
      !promotion.isActive ||
      (promotion.startAt && promotion.startAt.getTime() > now) ||
      (promotion.endAt && promotion.endAt.getTime() < now) ||
      (promotion.usageLimit !== null &&
        promotion.usedCount >= promotion.usageLimit) ||
      (promotion.minimumAmount !== null && amount < Number(promotion.minimumAmount))
    ) {
      res.status(409).json({
        success: false,
        message: "Promotion is unavailable for this amount",
      });
      return;
    }

    const discount =
      promotion.type === "PERCENTAGE"
        ? amount * (Number(promotion.value) / 100)
        : Number(promotion.value);
    res.json({
      success: true,
      message: "Promotion is valid",
      data: {
        code: promotion.code,
        discount: Math.min(Number(discount.toFixed(2)), amount),
        finalAmount: Math.max(amount - discount, 0),
      },
    });
  } catch (error) {
    console.error("Validate promotion error:", error);
    res.status(500).json({ success: false, message: "Failed to validate promotion" });
  }
});

export default router;
