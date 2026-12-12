import { Router } from "express";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";

const router = Router();

router.post("/orders/:orderId/shipments", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const order = await db.orm.public.Order
      .where({ id: req.params.orderId })
      .first();
    if (!order) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }
    const { carrier, trackingNumber, status, items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({
        success: false,
        message: "At least one shipment item is required",
      });
      return;
    }

    const shipment = await db.transaction(async (tx) => {
      const created = await tx.orm.public.Shipment.create({
        orderId: order.id,
        carrier: carrier ?? null,
        trackingNumber: trackingNumber ?? null,
        status: status === "SHIPPED" || status === "DELIVERED" ? status : "PENDING",
        shippedAt: status === "SHIPPED" || status === "DELIVERED" ? new Date() : null,
        deliveredAt: status === "DELIVERED" ? new Date() : null,
      });
      for (const item of items) {
        if (
          typeof item.orderItemId !== "string" ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0
        ) {
          throw new Error("INVALID_SHIPMENT_ITEM");
        }
        const orderItem = await tx.orm.public.OrderItem
          .where({ id: item.orderItemId, orderId: order.id })
          .first();
        if (!orderItem) {
          throw new Error("ORDER_ITEM_NOT_FOUND");
        }
        if (item.quantity > orderItem.quantity) {
          throw new Error("SHIPMENT_QUANTITY_EXCEEDS_ORDER");
        }
        await tx.orm.public.ShipmentItem.create({
          shipmentId: created.id,
          orderItemId: orderItem.id,
          quantity: item.quantity,
        });
      }
      if (status === "DELIVERED" || status === "SHIPPED") {
        await tx.orm.public.Order
          .where({ id: order.id })
          .update({ status: status === "DELIVERED" ? "DELIVERED" : "SHIPPED" });
      }
      return created;
    });

    res.status(201).json({
      success: true,
      message: "Shipment created",
      data: shipment,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVALID_SHIPMENT_ITEM") {
      res.status(400).json({ success: false, message: "Invalid shipment item" });
      return;
    }
    if (message === "ORDER_ITEM_NOT_FOUND") {
      res.status(404).json({ success: false, message: "Order item not found" });
      return;
    }
    if (message === "SHIPMENT_QUANTITY_EXCEEDS_ORDER") {
      res.status(400).json({
        success: false,
        message: "Shipment quantity exceeds the ordered quantity",
      });
      return;
    }
    console.error("Create shipment error:", error);
    res.status(500).json({ success: false, message: "Failed to create shipment" });
  }
});

router.patch("/shipments/:id/status", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const shipment = await db.orm.public.Shipment
      .where({ id: req.params.id })
      .first();
    if (!shipment) {
      res.status(404).json({ success: false, message: "Shipment not found" });
      return;
    }
    const { status, carrier, trackingNumber } = req.body;
    if (!["PENDING", "SHIPPED", "IN_TRANSIT", "DELIVERED", "RETURNED"].includes(status)) {
      res.status(400).json({ success: false, message: "Invalid shipment status" });
      return;
    }

    const updated = await db.orm.public.Shipment
      .where({ id: shipment.id })
      .update({
        status,
        ...(typeof carrier === "string" && { carrier }),
        ...(typeof trackingNumber === "string" && { trackingNumber }),
        ...(status === "SHIPPED" && { shippedAt: new Date() }),
        ...(status === "DELIVERED" && { deliveredAt: new Date() }),
      });
    if (status === "DELIVERED" || status === "SHIPPED") {
      await db.orm.public.Order
        .where({ id: shipment.orderId })
        .update({ status: status === "DELIVERED" ? "DELIVERED" : "SHIPPED" });
    }
    res.json({
      success: true,
      message: "Shipment status updated",
      data: updated,
    });
  } catch (error) {
    console.error("Update shipment status error:", error);
    res.status(500).json({ success: false, message: "Failed to update shipment" });
  }
});

router.post("/orders/:orderId/rma", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const order = await db.orm.public.Order
      .where({ id: req.params.orderId, userId: authReq.user!.userId })
      .first();
    if (!order) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }
    const reason = typeof req.body.reason === "string"
      ? req.body.reason.trim()
      : "";
    if (!reason) {
      res.status(400).json({ success: false, message: "Return reason is required" });
      return;
    }
    const rma = await db.orm.public.Rma.create({
      orderId: order.id,
      reason,
      status: "REQUESTED",
    });
    res.status(201).json({
      success: true,
      message: "Return request created",
      data: rma,
    });
  } catch (error) {
    console.error("Create RMA error:", error);
    res.status(500).json({ success: false, message: "Failed to create return request" });
  }
});

router.post("/orders/:orderId/warranty", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const order = await db.orm.public.Order
      .where({ id: req.params.orderId, userId: authReq.user!.userId })
      .first();
    if (!order) {
      res.status(404).json({ success: false, message: "Order not found" });
      return;
    }
    const { productId, description } = req.body;
    if (
      typeof productId !== "string" ||
      !productId ||
      typeof description !== "string" ||
      !description.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Product and warranty issue description are required",
      });
      return;
    }
    const claim = await db.orm.public.WarrantyClaim.create({
      orderId: order.id,
      productId,
      description: description.trim(),
      status: "OPEN",
    });
    res.status(201).json({
      success: true,
      message: "Warranty claim created",
      data: claim,
    });
  } catch (error) {
    console.error("Create warranty claim error:", error);
    res.status(500).json({ success: false, message: "Failed to create warranty claim" });
  }
});

router.patch("/rma/:id/status", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const rma = await db.orm.public.Rma
      .where({ id: req.params.id })
      .first();
    if (!rma) {
      res.status(404).json({ success: false, message: "RMA not found" });
      return;
    }
    const { status, resolution } = req.body;
    if (!["REQUESTED", "APPROVED", "REJECTED", "RECEIVED", "INSPECTED", "COMPLETED"].includes(status)) {
      res.status(400).json({ success: false, message: "Invalid RMA status" });
      return;
    }
    const updated = await db.orm.public.Rma
      .where({ id: rma.id })
      .update({
        status,
        ...(typeof resolution === "string" && { resolution }),
      });
    res.json({
      success: true,
      message: "RMA status updated",
      data: updated,
    });
  } catch (error) {
    console.error("Update RMA status error:", error);
    res.status(500).json({ success: false, message: "Failed to update RMA" });
  }
});

export default router;
