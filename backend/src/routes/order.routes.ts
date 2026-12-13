
import { Router } from "express";
import { randomUUID } from "crypto";
import { db } from "../prisma/db.js";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { logAdminActivity } from "../utils/admin-activity-log.js";
import {
  effectiveNgnPrice,
  getLatestUsdNgnRate,
} from "../utils/pricing.js";

const router = Router();

const getRequestDetails = (req: AuthRequest) => ({
  adminId: req.user!.userId,
  ipAddress: req.ip,
  userAgent: req.get("user-agent") ?? null,
});

class CheckoutError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
  }
}

// GET /api/orders/track?number=DM-... (public order tracking)
router.get("/track", async (req, res) => {
  try {
    const number = String(req.query.number ?? "").trim();
    if (!number) {
      res.status(400).json({ success: false, message: "Order number is required" });
      return;
    }

    const matches = await db.orm.public.Order
      .where({ orderNumber: number })
      .limit(1)
      .all();
    const order = matches[0];

    if (!order) {
      res.status(404).json({ success: false, message: "No order found with that number" });
      return;
    }

    const [items, shipments] = await Promise.all([
      db.orm.public.OrderItem.where({ orderId: order.id }).limit(100).all(),
      db.orm.public.Shipment.where({ orderId: order.id }).limit(10).all(),
    ]);

    res.json({
      success: true,
      message: "Order tracking fetched",
      data: {
        orderNumber: order.orderNumber,
        status: order.status,
        totalAmount: order.totalAmount,
        createdAt: order.createdAt,
        shippingCity: order.shippingCity,
        shippingState: order.shippingState,
        shippingCountry: order.shippingCountry,
        items: items.map((item) => ({
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
        shipments: shipments.map((shipment) => ({
          status: shipment.status,
          carrier: shipment.carrier,
          trackingNumber: shipment.trackingNumber,
          shippedAt: shipment.shippedAt,
          deliveredAt: shipment.deliveredAt,
        })),
      },
    });
  } catch (error) {
    console.error("Track order error:", error);
    res.status(500).json({ success: false, message: "Failed to track order" });
  }
});

// GET /api/orders
router.get("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const orders = await db.orm.public.Order.where({ userId }).limit(100).all();

    const ordersWithDetails = [];

    for (const order of orders) {
      const items = await db.orm.public.OrderItem.where({ orderId: order.id })
        .limit(100)
        .all();

      const payments = await db.orm.public.Payment.where({ orderId: order.id })
        .limit(1)
        .all();

      ordersWithDetails.push({
        ...order,
        items,
        payment: payments[0] ?? null,
      });
    }

    res.json({
      success: true,
      message: "Orders fetched successfully",
      count: ordersWithDetails.length,
      data: ordersWithDetails,
    });
  } catch (error) {
    console.error("Fetch orders error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch orders",
    });
  }
});

// GET /api/orders/all
router.get("/all", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { status, paymentStatus, email, orderNumber } = req.query;

    let orders = await db.orm.public.Order.limit(500).all();

    if (status) {
      orders = orders.filter(
        (order) => order.status === String(status).toUpperCase(),
      );
    }

    if (orderNumber) {
      orders = orders.filter((order) =>
        order.orderNumber
          .toLowerCase()
          .includes(String(orderNumber).toLowerCase()),
      );
    }

    const ordersWithDetails = [];

    for (const order of orders) {
      const users = await db.orm.public.User.where({
        id: order.userId,
      })
        .limit(1)
        .all();

      const customer = users[0] ?? null;

      if (
        email &&
        !customer?.email
          .toLowerCase()
          .includes(String(email).toLowerCase())
      ) {
        continue;
      }

      const items = await db.orm.public.OrderItem.where({
        orderId: order.id,
      })
        .limit(100)
        .all();

      const payments = await db.orm.public.Payment.where({
        orderId: order.id,
      })
        .limit(1)
        .all();

      const payment = payments[0] ?? null;

      if (
        paymentStatus &&
        payment?.status !== String(paymentStatus).toUpperCase()
      ) {
        continue;
      }

      ordersWithDetails.push({
        ...order,
        customer: customer
          ? {
              id: customer.id,
              firstName: customer.firstName,
              lastName: customer.lastName,
              email: customer.email,
            }
          : null,
        items,
        payment,
      });
    }

    res.json({
      success: true,
      message: "Orders fetched successfully",
      count: ordersWithDetails.length,
      filters: {
        status: status ?? null,
        paymentStatus: paymentStatus ?? null,
        email: email ?? null,
        orderNumber: orderNumber ?? null,
      },
      data: ordersWithDetails,
    });
  } catch (error) {
    console.error("Fetch filtered orders error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch orders",
    });
  }
});

// GET /api/orders/:id
router.get("/:id", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const orderId = String(req.params.id);

    const orders = await db.orm.public.Order.where({
      id: orderId,
      userId,
    })
      .limit(1)
      .all();

    if (orders.length === 0) {
      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    const order = orders[0];

    const items = await db.orm.public.OrderItem.where({ orderId: order.id })
      .limit(100)
      .all();

    const payments = await db.orm.public.Payment.where({ orderId: order.id })
      .limit(1)
      .all();

    res.json({
      success: true,
      message: "Order fetched successfully",
      data: {
        ...order,
        items,
        payment: payments[0] ?? null,
      },
    });
  } catch (error) {
    console.error("Fetch order error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch order",
    });
  }
});

// GET /api/orders/admin/:id
router.get(
  "/admin/:id",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const orderId = String(req.params.id);

      const orders = await db.orm.public.Order.where({
        id: orderId,
      })
        .limit(1)
        .all();

      if (orders.length === 0) {
        res.status(404).json({
          success: false,
          message: "Order not found",
        });
        return;
      }

      const order = orders[0];

      const users = await db.orm.public.User.where({
        id: order.userId,
      })
        .limit(1)
        .all();

      const items = await db.orm.public.OrderItem.where({
        orderId: order.id,
      })
        .limit(100)
        .all();

      const payments = await db.orm.public.Payment.where({
        orderId: order.id,
      })
        .limit(1)
        .all();

      res.json({
        success: true,
        message: "Order details fetched successfully",
        data: {
          ...order,
          customer: users[0]
            ? {
                id: users[0].id,
                firstName: users[0].firstName,
                lastName: users[0].lastName,
                email: users[0].email,
                phone: users[0].phone,
              }
            : null,
          items,
          payment: payments[0] ?? null,
        },
      });
    } catch (error) {
      console.error("Fetch admin order details error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch order details",
      });
    }
  },
);

// PATCH /api/orders/:id/cancel
router.patch("/:id/cancel", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const orderId = String(req.params.id);

    const result = await db.transaction(async (tx) => {
      const orders = await tx.orm.public.Order.where({ id: orderId, userId })
        .forUpdate()
        .limit(1)
        .all();

      if (orders.length === 0) {
        throw new CheckoutError("Order not found", 404);
      }

      const order = orders[0];

      if (order.status !== "PENDING") {
        throw new CheckoutError("Only pending orders can be cancelled", 400);
      }

      const payments = await tx.orm.public.Payment.where({ orderId: order.id })
        .forUpdate()
        .limit(1)
        .all();

      if (payments.length === 0) {
        throw new CheckoutError("Payment record not found", 404);
      }

      const payment = payments[0];

      if (payment.status !== "PENDING") {
        throw new CheckoutError(
          "Only unpaid orders can be cancelled. Paid orders require a refund.",
          400,
        );
      }

      const items = await tx.orm.public.OrderItem.where({ orderId: order.id })
        .forUpdate()
        .limit(100)
        .all();

      if (items.length === 0) {
        throw new CheckoutError("Order has no items", 400);
      }

      const orderedItems = [...items].sort((a, b) =>
        a.productId.localeCompare(b.productId),
      );

      for (const item of orderedItems) {
        const products = await tx.orm.public.Product.where({
          id: item.productId,
        })
          .forUpdate()
          .limit(1)
          .all();

        if (products.length === 0) {
          throw new CheckoutError(
            `Product ${item.productName} could not be found`,
            409,
          );
        }

        const product = products[0];
        const previousStock = product.stock;
        const newStock = previousStock + item.quantity;

        const updatedProduct = await tx.orm.public.Product
          .where({ id: product.id })
          .update({
            stock: newStock,
          });

        if (!updatedProduct) {
          throw new CheckoutError(
            `Failed to restore stock for ${item.productName}`,
            500,
          );
        }

        await tx.orm.public.InventoryMovement.create({
          productId: product.id,
          adminId: null,
          movementType: "RETURN",
          quantity: item.quantity,
          previousStock,
          newStock,
          reason: `Stock restored after cancellation of order ${order.orderNumber}`,
          reference: order.orderNumber,
        });
      }

      const updatedPayment = await tx.orm.public.Payment.where({
        id: payment.id,
        status: "PENDING",
      }).update({
        status: "CANCELLED",
      });

      if (!updatedPayment) {
        throw new CheckoutError(
          "Payment status changed. Please try again.",
          409,
        );
      }

      const updatedOrder = await tx.orm.public.Order.where({
        id: order.id,
        status: "PENDING",
      }).update({
        status: "CANCELLED",
      });

      if (!updatedOrder) {
        throw new CheckoutError("Order status changed. Please try again.", 409);
      }

      await tx.orm.public.Notification.create({
        userId,
        type: "ORDER_STATUS",
        title: "Order cancelled",
        body: `Your order ${order.orderNumber} was cancelled and the payment was not processed. Stock has been restored.`,
      });

      return {
        order: updatedOrder,
        payment: updatedPayment,
        restoredItems: items.length,
      };
    });

    res.json({
      success: true,
      message: "Order cancelled and product stock restored successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof CheckoutError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Cancel order error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to cancel order",
    });
  }
});

// PATCH /api/orders/:id/status
router.patch(
  "/:id/status",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const authReq = req as AuthRequest;
      const orderId = String(req.params.id);
      const { status } = req.body;

      const allowedStatuses = [
        "PENDING",
        "PROCESSING",
        "SHIPPED",
        "DELIVERED",
      ];

      if (!allowedStatuses.includes(status)) {
        res.status(400).json({
          success: false,
          message: "Invalid order status",
        });
        return;
      }

      const orders = await db.orm.public.Order.where({ id: orderId })
        .limit(1)
        .all();

      if (orders.length === 0) {
        res.status(404).json({
          success: false,
          message: "Order not found",
        });
        return;
      }

      const existingOrder = orders[0];

      const updatedOrders = await db.orm.public.Order.where({
        id: orderId,
      }).update({ status });

      await logAdminActivity({
        ...getRequestDetails(authReq),
        action: "UPDATE_STATUS",
        resourceType: "ORDER",
        resourceId: orderId,
        description: `Changed order ${existingOrder.orderNumber} status from ${existingOrder.status} to ${status}`,
      });

      await db.orm.public.Notification.create({
        userId: existingOrder.userId,
        type: "ORDER_STATUS",
        title: "Order status updated",
        body: `Your order ${existingOrder.orderNumber} is now ${status.toLowerCase()}.`,
      });

      res.json({
        success: true,
        message: "Order status updated successfully",
        data: updatedOrders,
      });
    } catch (error) {
      console.error("Update order status error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to update order status",
      });
    }
  },
);

// POST /api/orders
router.post("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const { addressId, promotionCode, shippingCost, taxAmount } = req.body;
    const idempotencyKey = req.get("Idempotency-Key")?.trim();

    if (
      idempotencyKey &&
      (idempotencyKey.length > 128 ||
        !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey))
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid Idempotency-Key header",
      });
      return;
    }

    if (idempotencyKey) {
      const existingOrder = await db.orm.public.Order
        .where({ idempotencyKey, userId })
        .first();
      if (existingOrder) {
        const existingPayment = await db.orm.public.Payment
          .where({ orderId: existingOrder.id })
          .first();
        const existingItems = await db.orm.public.OrderItem
          .where({ orderId: existingOrder.id })
          .all();
        res.status(201).json({
          success: true,
          message: "Existing order returned for idempotency key",
          data: {
            order: existingOrder,
            items: existingItems,
            payment: existingPayment,
          },
        });
        return;
      }
    }

    if (!addressId) {
      res.status(400).json({
        success: false,
        message: "Delivery address is required",
      });
      return;
    }

    const usdRate = await getLatestUsdNgnRate();

    const result = await db.transaction(async (tx) => {
      const addresses = await tx.orm.public.Address.where({
        id: String(addressId),
        userId,
      })
        .limit(1)
        .all();

      if (addresses.length === 0) {
        throw new CheckoutError("Delivery address not found", 404);
      }

      const address = addresses[0];

      const carts = await tx.orm.public.Cart.where({ userId })
        .forUpdate()
        .limit(1)
        .all();

      if (carts.length === 0) {
        throw new CheckoutError("Your cart is empty", 400);
      }

      const cart = carts[0];

      const cartItems = await tx.orm.public.CartItem.where({ cartId: cart.id })
        .forUpdate()
        .limit(100)
        .all();

      if (cartItems.length === 0) {
        throw new CheckoutError("Your cart is empty", 400);
      }

      const orderProducts = [];

      const orderedCartItems = [...cartItems].sort((a, b) =>
        a.productId.localeCompare(b.productId),
      );

      for (const item of orderedCartItems) {
        const products = await tx.orm.public.Product.where({
          id: item.productId,
          isActive: true,
        })
          .forUpdate()
          .limit(1)
          .all();

        if (products.length === 0) {
          throw new CheckoutError("A product in your cart is unavailable", 400);
        }

        const product = products[0];

        if (product.stock < item.quantity) {
          throw new CheckoutError(
            `Insufficient stock for ${product.name}`,
            400,
          );
        }

        orderProducts.push({
          item,
          product,
        });
      }

      const subtotalAmount = orderProducts.reduce(
        (total, entry) =>
          total +
          effectiveNgnPrice(entry.product, usdRate) *
            entry.item.quantity,
        0,
      );

      let discountAmount = 0;
      let normalizedPromotionCode: string | null = null;
      if (
        typeof promotionCode === "string" &&
        promotionCode.trim()
      ) {
        normalizedPromotionCode = promotionCode.trim().toUpperCase();
        const promotion = await tx.orm.public.Promotion
          .where({ code: normalizedPromotionCode })
          .first();
        const now = Date.now();
        if (
          !promotion ||
          !promotion.isActive ||
          (promotion.startAt && promotion.startAt.getTime() > now) ||
          (promotion.endAt && promotion.endAt.getTime() < now) ||
          (promotion.usageLimit !== null &&
            promotion.usedCount >= promotion.usageLimit) ||
          (promotion.minimumAmount !== null &&
            subtotalAmount < Number(promotion.minimumAmount))
        ) {
          throw new CheckoutError("Promotion is unavailable", 409);
        }
        discountAmount =
          promotion.type === "PERCENTAGE"
            ? subtotalAmount * (Number(promotion.value) / 100)
            : Number(promotion.value);
        discountAmount = Math.min(discountAmount, subtotalAmount);
        await tx.orm.public.Promotion
          .where({ id: promotion.id })
          .update({ usedCount: promotion.usedCount + 1 });
      }

      const deliveryCost =
        shippingCost === undefined
          ? 0
          : Number(shippingCost);
      if (!Number.isFinite(deliveryCost) || deliveryCost < 0) {
        throw new CheckoutError("Delivery cost must be valid", 400);
      }
      const tax =
        taxAmount === undefined ? 0 : Number(taxAmount);
      if (!Number.isFinite(tax) || tax < 0) {
        throw new CheckoutError("Tax amount must be valid", 400);
      }
      const totalAmount =
        subtotalAmount - discountAmount + deliveryCost + tax;

      const orderNumber = `DM-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

      const order = await tx.orm.public.Order.create({
        userId,
        orderNumber,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        totalAmount: totalAmount.toFixed(2),
        discountAmount: discountAmount.toFixed(2),
        shippingCost: deliveryCost.toFixed(2),
        taxAmount: tax.toFixed(2),
        promotionCode: normalizedPromotionCode,
        shippingFullName: address.fullName,
        shippingPhone: address.phone,
        shippingAddress: address.street,
        shippingCity: address.city,
        shippingState: address.state,
        shippingCountry: address.country,
      });

      const createdItems = [];

      for (const entry of orderProducts) {
        const unitPrice = effectiveNgnPrice(entry.product, usdRate);
        const subtotal = unitPrice * entry.item.quantity;

        const orderItem = await tx.orm.public.OrderItem.create({
          orderId: order.id,
          productId: entry.product.id,
          productName: entry.product.name,
          quantity: entry.item.quantity,
          unitPrice: unitPrice.toFixed(2),
          subtotal: subtotal.toFixed(2),
        });

        createdItems.push(orderItem);

        const previousStock = entry.product.stock;
        const newStock = previousStock - entry.item.quantity;

        if (newStock < 0) {
          throw new CheckoutError(
            `Insufficient stock for ${entry.product.name}`,
            400,
          );
        }

        const updatedProduct = await tx.orm.public.Product
          .where({ id: entry.product.id })
          .update({
            stock: newStock,
          });

        if (!updatedProduct) {
          throw new CheckoutError(
            `Failed to update stock for ${entry.product.name}`,
            500,
          );
        }

        await tx.orm.public.InventoryMovement.create({
          productId: entry.product.id,
          adminId: null,
          movementType: "OUT",
          quantity: entry.item.quantity,
          previousStock,
          newStock,
          reason: `Stock deducted for order ${order.orderNumber}`,
          reference: order.orderNumber,
        });
      }

      const paymentReference = `DM-PAY-${randomUUID()}`;

      const payment = await tx.orm.public.Payment.create({
        orderId: order.id,
        amount: totalAmount.toFixed(2),
        provider: "PAYSTACK",
        reference: paymentReference,
      });

      await tx.orm.public.Notification.create({
        userId,
        type: "ORDER_STATUS",
        title: "Order placed",
        body: `Your order ${order.orderNumber} has been placed and is awaiting payment. Total: ₦${totalAmount.toFixed(2)}.`,
      });

      for (const item of cartItems) {
        await tx.orm.public.CartItem.where({ id: item.id }).delete();
      }

      return {
        order,
        items: createdItems,
        payment,
      };
    });

    res.status(201).json({
      success: true,
      message: "Order created successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof CheckoutError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Order creation error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create order",
    });
  }
});

export default router;
