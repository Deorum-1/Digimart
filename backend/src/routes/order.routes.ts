import { Router } from "express";
import { randomUUID } from "crypto";
import { db } from "../prisma/db.js";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";

const router = Router();

class CheckoutError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
  }
}


// GET /api/orders
router.get("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const orders = await db.orm.public.Order
      .where({ userId })
      .limit(100)
      .all();

    const ordersWithDetails = [];

    for (const order of orders) {
      const items = await db.orm.public.OrderItem
        .where({ orderId: order.id })
        .limit(100)
        .all();

      const payments = await db.orm.public.Payment
        .where({ orderId: order.id })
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
router.get(
  "/all",
  authenticate,
  authorize("ADMIN"),
  async (_req, res) => {
    try {
      const orders = await db.orm.public.Order
        .limit(100)
        .all();

      const ordersWithDetails = [];

      for (const order of orders) {
        const items = await db.orm.public.OrderItem
          .where({ orderId: order.id })
          .limit(100)
          .all();

        const payments = await db.orm.public.Payment
          .where({ orderId: order.id })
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
        message: "All orders fetched successfully",
        count: ordersWithDetails.length,
        data: ordersWithDetails,
      });
    } catch (error) {
      console.error("Fetch all orders error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch all orders",
      });
    }
  }
);



// GET /api/orders/:id
router.get("/:id", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const orderId = String(req.params.id);

    const orders = await db.orm.public.Order
      .where({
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

    const items = await db.orm.public.OrderItem
      .where({ orderId: order.id })
      .limit(100)
      .all();

    const payments = await db.orm.public.Payment
      .where({ orderId: order.id })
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


// PATCH /api/orders/:id/cancel
router.patch("/:id/cancel", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const orderId = String(req.params.id);

    const result = await db.transaction(async (tx) => {
      // 1. Find and lock the customer's order
      const orders = await tx.orm.public.Order
        .where({ id: orderId, userId })
        .forUpdate()
        .limit(1)
        .all();

      if (orders.length === 0) {
        throw new CheckoutError("Order not found", 404);
      }

      const order = orders[0];

      // 2. Only pending orders can be cancelled this way
      if (order.status !== "PENDING") {
        throw new CheckoutError(
          "Only pending orders can be cancelled",
          400,
        );
      }

      // 3. Find and lock the payment
      const payments = await tx.orm.public.Payment
        .where({ orderId: order.id })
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

      // 4. Fetch and lock order items
      const items = await tx.orm.public.OrderItem
        .where({ orderId: order.id })
        .forUpdate()
        .limit(100)
        .all();

      if (items.length === 0) {
        throw new CheckoutError("Order has no items", 400);
      }

      // 5. Restore product stock
      for (const item of items) {
        const products = await tx.orm.public.Product
          .where({ id: item.productId })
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

        await tx.orm.public.Product
          .where({ id: product.id })
          .update({
            stock: product.stock + item.quantity,
          });
      }

      // 6. Mark payment as cancelled
      const updatedPayment = await tx.orm.public.Payment
        .where({
          id: payment.id,
          status: "PENDING",
        })
        .update({
          status: "CANCELLED",
        });

      if (!updatedPayment) {
        throw new CheckoutError(
          "Payment status changed. Please try again.",
          409,
        );
      }

      // 7. Mark order as cancelled
      const updatedOrder = await tx.orm.public.Order
        .where({
          id: order.id,
          status: "PENDING",
        })
        .update({
          status: "CANCELLED",
        });

      if (!updatedOrder) {
        throw new CheckoutError(
          "Order status changed. Please try again.",
          409,
        );
      }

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
      const orderId = String(req.params.id);
      const { status } = req.body;

      const allowedStatuses = [
        "PENDING",
        "PROCESSING",
        "SHIPPED",
        "DELIVERED",
        "CANCELLED",
      ];

      if (!allowedStatuses.includes(status)) {
        res.status(400).json({
          success: false,
          message: "Invalid order status",
        });
        return;
      }

      const orders = await db.orm.public.Order
        .where({ id: orderId })
        .limit(1)
        .all();

      if (orders.length === 0) {
        res.status(404).json({
          success: false,
          message: "Order not found",
        });
        return;
      }

      const updatedOrders = await db.orm.public.Order
        .where({ id: orderId })
        .update({ status });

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
  }
);


// POST /api/orders
router.post("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const { addressId } = req.body;

    if (!addressId) {
      res.status(400).json({
        success: false,
        message: "Delivery address is required",
      });
      return;
    }

    const result = await db.transaction(async (tx) => {
      // 1. Verify delivery address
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

      // 2. Find and lock customer's cart
      const carts = await tx.orm.public.Cart.where({ userId })
        .forUpdate()
        .limit(1)
        .all();

      if (carts.length === 0) {
        throw new CheckoutError("Your cart is empty", 400);
      }

      const cart = carts[0];

      // 3. Fetch and lock cart items
      const cartItems = await tx.orm.public.CartItem.where({ cartId: cart.id })
        .forUpdate()
        .limit(100)
        .all();

      if (cartItems.length === 0) {
        throw new CheckoutError("Your cart is empty", 400);
      }

      // 4. Validate products and stock
      const orderProducts = [];

      for (const item of cartItems) {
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

      // 5. Calculate order total
      const totalAmount = orderProducts.reduce(
        (total, entry) =>
          total + Number(entry.product.price) * entry.item.quantity,
        0,
      );

      // 6. Generate unique order number
      const orderNumber = `DM-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

      // 7. Create order
      const order = await tx.orm.public.Order.create({
        userId,
        orderNumber,
        totalAmount: totalAmount.toFixed(2),
        shippingFullName: address.fullName,
        shippingPhone: address.phone,
        shippingAddress: address.street,
        shippingCity: address.city,
        shippingState: address.state,
        shippingCountry: address.country,
      });

      // 8. Create order items and reduce stock
      const createdItems = [];

      for (const entry of orderProducts) {
        const unitPrice = Number(entry.product.price);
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

        await tx.orm.public.Product.where({ id: entry.product.id }).update({
          stock: entry.product.stock - entry.item.quantity,
        });
      }

      // 9. Create pending payment record
      const paymentReference = `DM-PAY-${randomUUID()}`;

      const payment = await tx.orm.public.Payment.create({
        orderId: order.id,
        amount: totalAmount.toFixed(2),
        provider: "PAYSTACK",
        reference: paymentReference,
      });

      // 10. Clear customer's cart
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
