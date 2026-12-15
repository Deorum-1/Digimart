import { randomUUID } from "node:crypto";
import { Router } from "express";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";

const router = Router();
const positiveInteger = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

// Customer dashboard and order history
router.get("/customer/dashboard", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const orders = await db.orm.public.Order
    .where({ userId: authReq.user!.userId })
    .limit(500)
    .all();
  const orderIds = orders.map((order) => order.id);
  const payments = await db.orm.public.Payment.limit(5000).all();
  const relevantPayments = payments.filter((payment) =>
    orderIds.includes(payment.orderId),
  );
  const successful = relevantPayments.filter((payment) => payment.status === "SUCCESS");

  res.json({
    success: true,
    message: "Customer dashboard fetched",
    data: {
      orderCount: orders.length,
      openOrderCount: orders.filter((order) =>
        ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED"].includes(order.status),
      ).length,
      completedOrderCount: orders.filter((order) =>
        ["DELIVERED", "COMPLETED"].includes(order.status),
      ).length,
      spentAmount: successful.reduce((total, payment) => total + Number(payment.amount), 0),
      recentOrders: orders.slice(0, 10),
    },
  });
});

router.get("/customer/history", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const orders = await db.orm.public.Order
    .where({ userId: authReq.user!.userId })
    .limit(limit)
    .all();
  const data = [];
  for (const order of orders) {
    const items = await db.orm.public.OrderItem
      .where({ orderId: order.id })
      .limit(100)
      .all();
    data.push({ ...order, items });
  }
  res.json({ success: true, message: "Customer order history fetched", data });
});

// Wishlist
router.get("/wishlist", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const items = await db.orm.public.WishlistItem
    .where({ userId: authReq.user!.userId })
    .limit(500)
    .all();
  res.json({ success: true, message: "Wishlist fetched", data: items });
});

router.post("/wishlist", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  if (typeof req.body.productId !== "string") {
    res.status(400).json({ success: false, message: "Product ID is required" });
    return;
  }
  const product = await db.orm.public.Product
    .where({ id: req.body.productId })
    .first();
  if (!product) {
    res.status(404).json({ success: false, message: "Product not found" });
    return;
  }
  const existing = await db.orm.public.WishlistItem
    .where({ userId: authReq.user!.userId, productId: product.id })
    .first();
  if (existing) {
    res.status(200).json({ success: true, message: "Product already in wishlist", data: existing });
    return;
  }
  const item = await db.orm.public.WishlistItem.create({
    userId: authReq.user!.userId,
    productId: product.id,
  });
  res.status(201).json({ success: true, message: "Product added to wishlist", data: item });
});

router.delete("/wishlist/:productId", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const item = await db.orm.public.WishlistItem
    .where({ userId: authReq.user!.userId, productId: req.params.productId })
    .first();
  if (!item) {
    res.status(404).json({ success: false, message: "Wishlist item not found" });
    return;
  }
  await db.orm.public.WishlistItem.where({ id: item.id }).delete();
  res.json({ success: true, message: "Product removed from wishlist" });
});

// Compare list
const COMPARE_LIMIT = 4;

router.get("/compare", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const items = await db.orm.public.CompareItem
    .where({ userId: authReq.user!.userId })
    .orderBy((item) => item.createdAt.asc())
    .limit(COMPARE_LIMIT)
    .all();
  res.json({ success: true, message: "Compare list fetched", data: items });
});

router.post("/compare", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  if (typeof req.body.productId !== "string") {
    res.status(400).json({ success: false, message: "Product ID is required" });
    return;
  }
  const product = await db.orm.public.Product
    .where({ id: req.body.productId })
    .first();
  if (!product) {
    res.status(404).json({ success: false, message: "Product not found" });
    return;
  }
  const existing = await db.orm.public.CompareItem
    .where({ userId: authReq.user!.userId, productId: product.id })
    .first();
  if (existing) {
    res.status(200).json({ success: true, message: "Product already in compare list", data: existing });
    return;
  }
  const current = await db.orm.public.CompareItem
    .where({ userId: authReq.user!.userId })
    .orderBy((item) => item.createdAt.asc())
    .all();
  // Keep the list bounded: drop the oldest entry when it is full.
  if (current.length >= COMPARE_LIMIT) {
    await db.orm.public.CompareItem.where({ id: current[0].id }).delete();
  }
  const item = await db.orm.public.CompareItem.create({
    userId: authReq.user!.userId,
    productId: product.id,
  });
  res.status(201).json({ success: true, message: "Product added to compare list", data: item });
});

router.delete("/compare/:productId", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const item = await db.orm.public.CompareItem
    .where({ userId: authReq.user!.userId, productId: req.params.productId })
    .first();
  if (!item) {
    res.status(404).json({ success: false, message: "Compare item not found" });
    return;
  }
  await db.orm.public.CompareItem.where({ id: item.id }).delete();
  res.json({ success: true, message: "Product removed from compare list" });
});

router.delete("/compare", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  await db.orm.public.CompareItem.where({ userId: authReq.user!.userId }).delete();
  res.json({ success: true, message: "Compare list cleared" });
});

// Recently viewed products
router.get("/recently-viewed", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const items = await db.orm.public.RecentlyViewedProduct
    .where({ userId: authReq.user!.userId })
    .limit(50)
    .all();
  items.sort((a, b) => b.viewedAt.getTime() - a.viewedAt.getTime());
  res.json({ success: true, message: "Recently viewed products fetched", data: items });
});

router.post("/recently-viewed", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const productId = req.body.productId;
  if (typeof productId !== "string") {
    res.status(400).json({ success: false, message: "Product ID is required" });
    return;
  }
  const product = await db.orm.public.Product.where({ id: productId }).first();
  if (!product) {
    res.status(404).json({ success: false, message: "Product not found" });
    return;
  }
  const existing = await db.orm.public.RecentlyViewedProduct
    .where({ userId: authReq.user!.userId, productId: product.id })
    .first();
  if (existing) {
    const updated = await db.orm.public.RecentlyViewedProduct
      .where({ id: existing.id })
      .update({ viewedAt: new Date() });
    res.json({ success: true, message: "Recently viewed product updated", data: updated });
    return;
  }
  const item = await db.orm.public.RecentlyViewedProduct.create({
    userId: authReq.user!.userId,
    productId: product.id,
    viewedAt: new Date(),
  });
  res.status(201).json({ success: true, message: "Recently viewed product recorded", data: item });
});

// Guest cart and merge
router.post("/guest-cart", async (req, res) => {
  const { guestKey, productId, quantity = 1 } = req.body;
  if (typeof productId !== "string" || !positiveInteger(quantity)) {
    res.status(400).json({ success: false, message: "Valid product ID and quantity are required" });
    return;
  }
  const key = typeof guestKey === "string" && guestKey ? guestKey : randomUUID();
  const product = await db.orm.public.Product
    .where({ id: productId, isActive: true })
    .first();
  if (!product) {
    res.status(404).json({ success: false, message: "Product not found or unavailable" });
    return;
  }
  let cart = await db.orm.public.GuestCart.where({ guestKey: key }).first();
  if (!cart) {
    cart = await db.orm.public.GuestCart.create({
      guestKey: key,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
  }
  const existing = await db.orm.public.GuestCartItem
    .where({ cartId: cart.id, productId: product.id })
    .first();
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  if (nextQuantity > product.stock) {
    res.status(409).json({ success: false, message: "Insufficient stock" });
    return;
  }
  const item = existing
    ? await db.orm.public.GuestCartItem.where({ id: existing.id }).update({ quantity: nextQuantity })
    : await db.orm.public.GuestCartItem.create({
        cartId: cart.id,
        productId: product.id,
        quantity,
      });
  res.status(201).json({ success: true, message: "Guest cart updated", data: { guestKey: key, item } });
});

router.post("/guest-cart/:guestKey/merge", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const guestCart = await db.orm.public.GuestCart
    .where({ guestKey: req.params.guestKey })
    .first();
  if (!guestCart) {
    res.status(404).json({ success: false, message: "Guest cart not found" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    let customerCart = await tx.orm.public.Cart
      .where({ userId: authReq.user!.userId })
      .first();
    if (!customerCart) {
      customerCart = await tx.orm.public.Cart.create({ userId: authReq.user!.userId });
    }
    const guestItems = await tx.orm.public.GuestCartItem
      .where({ cartId: guestCart.id })
      .limit(500)
      .all();
    let merged = 0;
    for (const guestItem of guestItems) {
      const existing = await tx.orm.public.CartItem
        .where({ cartId: customerCart.id, productId: guestItem.productId })
        .first();
      if (existing) {
        await tx.orm.public.CartItem
          .where({ id: existing.id })
          .update({ quantity: existing.quantity + guestItem.quantity });
      } else {
        await tx.orm.public.CartItem.create({
          cartId: customerCart.id,
          productId: guestItem.productId,
          quantity: guestItem.quantity,
        });
      }
      merged += 1;
    }
    await tx.orm.public.GuestCart.where({ id: guestCart.id }).delete();
    return merged;
  });
  res.json({ success: true, message: "Guest cart merged", data: { mergedItems: result } });
});

// Search analytics and synonyms
router.post("/search/analytics", async (req, res) => {
  const query = typeof req.body.query === "string" ? req.body.query.trim() : "";
  if (!query) {
    res.status(400).json({ success: false, message: "Search query is required" });
    return;
  }
  const normalizedQuery = query.toLowerCase().replace(/\s+/g, " ");
  const record = await db.orm.public.SearchAnalytic.create({
    query,
    normalizedQuery,
    resultCount: Number.isInteger(req.body.resultCount) ? req.body.resultCount : 0,
    userId: typeof req.body.userId === "string" ? req.body.userId : null,
    businessId: typeof req.body.businessId === "string" ? req.body.businessId : null,
  });
  res.status(201).json({ success: true, message: "Search event recorded", data: record });
});

router.get("/search/analytics", authenticate, authorize("ADMIN"), async (_req, res) => {
  const records = await db.orm.public.SearchAnalytic.limit(500).all();
  res.json({ success: true, message: "Search analytics fetched", data: records });
});

router.get("/search/synonyms", async (req, res) => {
  const term = typeof req.query.term === "string" ? req.query.term.trim().toLowerCase() : "";
  let synonyms = await db.orm.public.SearchSynonym
    .where({ isActive: true })
    .limit(500)
    .all();
  if (term) {
    synonyms = synonyms.filter((item) => item.term.toLowerCase() === term);
  }
  res.json({ success: true, message: "Search synonyms fetched", data: synonyms });
});

router.post("/search/synonyms", authenticate, authorize("ADMIN"), async (req, res) => {
  const term = typeof req.body.term === "string" ? req.body.term.trim().toLowerCase() : "";
  const synonym = typeof req.body.synonym === "string" ? req.body.synonym.trim().toLowerCase() : "";
  if (!term || !synonym) {
    res.status(400).json({ success: false, message: "Term and synonym are required" });
    return;
  }
  const record = await db.orm.public.SearchSynonym.create({ term, synonym, isActive: true });
  res.status(201).json({ success: true, message: "Search synonym created", data: record });
});

// Reservations and warehouse transfers
router.post("/inventory/reservations", authenticate, async (req, res) => {
  const { productId, quantity, expiresAt, orderId } = req.body;
  const authReq = req as AuthRequest;
  if (typeof productId !== "string" || !positiveInteger(quantity)) {
    res.status(400).json({ success: false, message: "Valid product ID and quantity are required" });
    return;
  }
  const expiry = expiresAt ? new Date(expiresAt) : new Date(Date.now() + 15 * 60 * 1000);
  if (Number.isNaN(expiry.getTime())) {
    res.status(400).json({ success: false, message: "Reservation expiry is invalid" });
    return;
  }
  const product = await db.orm.public.Product.where({ id: productId }).first();
  if (!product || product.stock < quantity) {
    res.status(409).json({ success: false, message: "Insufficient available stock" });
    return;
  }
  const reservation = await db.orm.public.StockReservation.create({
    productId,
    orderId: typeof orderId === "string" ? orderId : null,
    userId: authReq.user!.userId,
    quantity,
    status: "ACTIVE",
    expiresAt: expiry,
  });
  res.status(201).json({ success: true, message: "Stock reserved", data: reservation });
});

router.patch("/inventory/reservations/:id/release", authenticate, async (req, res) => {
  const reservation = await db.orm.public.StockReservation
    .where({ id: req.params.id })
    .first();
  if (!reservation) {
    res.status(404).json({ success: false, message: "Reservation not found" });
    return;
  }
  const updated = await db.orm.public.StockReservation
    .where({ id: reservation.id })
    .update({ status: "RELEASED", releasedAt: new Date() });
  res.json({ success: true, message: "Stock reservation released", data: updated });
});

router.post("/inventory/transfers", authenticate, authorize("ADMIN"), async (req, res) => {
  const { sourceWarehouseId, destinationWarehouseId, items, notes } = req.body;
  if (
    typeof sourceWarehouseId !== "string" ||
    typeof destinationWarehouseId !== "string" ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    res.status(400).json({ success: false, message: "Source, destination and transfer items are required" });
    return;
  }
  const transfer = await db.transaction(async (tx) => {
    const created = await tx.orm.public.StockTransfer.create({
      sourceWarehouseId,
      destinationWarehouseId,
      transferNumber: `ST-${randomUUID().slice(0, 8).toUpperCase()}`,
      status: "DRAFT",
      notes: typeof notes === "string" ? notes : null,
    });
    for (const item of items) {
      if (typeof item.productId !== "string" || !positiveInteger(item.quantity)) {
        throw new Error("INVALID_TRANSFER_ITEM");
      }
      await tx.orm.public.StockTransferItem.create({
        transferId: created.id,
        productId: item.productId,
        quantity: item.quantity,
      });
    }
    return created;
  });
  res.status(201).json({ success: true, message: "Stock transfer created", data: transfer });
});

// Invoices
router.get("/invoices", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const orders = await db.orm.public.Order
    .where({ userId: authReq.user!.userId })
    .limit(500)
    .all();
  const ids = new Set(orders.map((order) => order.id));
  const all = await db.orm.public.Invoice.limit(500).all();
  res.json({
    success: true,
    message: "Invoices fetched",
    data: all.filter((invoice) => ids.has(invoice.orderId)),
  });
});

router.post("/invoices", authenticate, authorize("ADMIN"), async (req, res) => {
  const { orderId, dueAt } = req.body;
  if (typeof orderId !== "string") {
    res.status(400).json({ success: false, message: "Order ID is required" });
    return;
  }
  const order = await db.orm.public.Order.where({ id: orderId }).first();
  if (!order) {
    res.status(404).json({ success: false, message: "Order not found" });
    return;
  }
  const existing = await db.orm.public.Invoice.where({ orderId }).first();
  if (existing) {
    res.status(200).json({ success: true, message: "Invoice already exists", data: existing });
    return;
  }
  const invoice = await db.orm.public.Invoice.create({
    orderId,
    invoiceNumber: `INV-${randomUUID().slice(0, 8).toUpperCase()}`,
    status: "ISSUED",
    subtotal: order.totalAmount,
    taxAmount: order.taxAmount,
    discountAmount: order.discountAmount,
    shippingCost: order.shippingCost,
    totalAmount: order.totalAmount,
    issuedAt: new Date(),
    dueAt: dueAt ? new Date(dueAt) : null,
  });
  res.status(201).json({ success: true, message: "Invoice created", data: invoice });
});

// Procurement approvals
router.post("/procurement/approvals", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const { businessId, quoteId, purchaseOrderId, amount, reason } = req.body;
  if (
    typeof businessId !== "string" ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount < 0
  ) {
    res.status(400).json({ success: false, message: "Business and valid amount are required" });
    return;
  }
  const membership = await db.orm.public.BusinessMember
    .where({ businessId, userId: authReq.user!.userId, status: "ACTIVE" })
    .first();
  if (!membership) {
    res.status(403).json({ success: false, message: "Business membership required" });
    return;
  }
  const approval = await db.orm.public.ProcurementApproval.create({
    businessId,
    quoteId: typeof quoteId === "string" ? quoteId : null,
    purchaseOrderId: typeof purchaseOrderId === "string" ? purchaseOrderId : null,
    requesterId: authReq.user!.userId,
    status: "PENDING",
    amount: String(amount),
    reason: typeof reason === "string" ? reason : null,
    requestedAt: new Date(),
  });
  res.status(201).json({ success: true, message: "Approval requested", data: approval });
});

router.patch("/procurement/approvals/:id", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const approval = await db.orm.public.ProcurementApproval
    .where({ id: req.params.id })
    .first();
  if (!approval) {
    res.status(404).json({ success: false, message: "Approval not found" });
    return;
  }
  const membership = await db.orm.public.BusinessMember
    .where({ businessId: approval.businessId, userId: authReq.user!.userId, status: "ACTIVE" })
    .first();
  if (!membership || !["OWNER", "APPROVER"].includes(membership.role)) {
    res.status(403).json({ success: false, message: "Approval permission required" });
    return;
  }
  if (!["APPROVED", "REJECTED", "CANCELLED"].includes(req.body.status)) {
    res.status(400).json({ success: false, message: "Invalid approval status" });
    return;
  }
  const updated = await db.orm.public.ProcurementApproval
    .where({ id: approval.id })
    .update({
      status: req.body.status,
      approverId: authReq.user!.userId,
      decisionNote: typeof req.body.decisionNote === "string" ? req.body.decisionNote : null,
      decidedAt: new Date(),
    });
  res.json({ success: true, message: "Approval decision recorded", data: updated });
});

// RMA exchanges
router.post("/fulfilment/exchanges", authenticate, async (req, res) => {
  const authReq = req as AuthRequest;
  const { rmaId, originalProductId, replacementProductId, quantity = 1, refundId } = req.body;
  if (
    typeof rmaId !== "string" ||
    typeof originalProductId !== "string" ||
    typeof replacementProductId !== "string" ||
    !positiveInteger(quantity)
  ) {
    res.status(400).json({ success: false, message: "Valid RMA and product details are required" });
    return;
  }
  const rma = await db.orm.public.Rma.where({ id: rmaId }).first();
  if (!rma) {
    res.status(404).json({ success: false, message: "RMA not found" });
    return;
  }
  const order = await db.orm.public.Order
    .where({ id: rma.orderId, userId: authReq.user!.userId })
    .first();
  if (!order) {
    res.status(403).json({ success: false, message: "RMA belongs to another customer" });
    return;
  }
  const exchange = await db.orm.public.RmaExchange.create({
    rmaId,
    originalProductId,
    replacementProductId,
    quantity,
    status: "REQUESTED",
    refundId: typeof refundId === "string" ? refundId : null,
  });
  res.status(201).json({ success: true, message: "Exchange requested", data: exchange });
});

export default router;
