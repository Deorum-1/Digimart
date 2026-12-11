import { Router } from "express";
import { db } from "../prisma/db.js";
import {
  authenticate,
  type AuthRequest,
} from "../middleware/auth.middleware.js";

const router = Router();



// GET /api/cart
router.get("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    // Find customer's cart
    const carts = await db.orm.public.Cart
      .where({ userId })
      .limit(1)
      .all();

    // Return empty cart if one doesn't exist
    if (carts.length === 0) {
      res.json({
        success: true,
        message: "Cart fetched successfully",
        data: {
          items: [],
          totalItems: 0,
        },
      });
      return;
    }

    const cart = carts[0];

    // Fetch cart items
    const cartItems = await db.orm.public.CartItem
      .where({ cartId: cart.id })
      .limit(100)
      .all();

    res.json({
      success: true,
      message: "Cart fetched successfully",
      data: {
        cartId: cart.id,
        items: cartItems,
        totalItems: cartItems.reduce(
          (total, item) => total + item.quantity,
          0
        ),
      },
    });
  } catch (error) {
    console.error("Cart fetching error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch cart",
    });
  }
});


 // POST /api/cart
router.post("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const { productId, quantity = 1 } = req.body;

    // Validate input
    if (!productId) {
      res.status(400).json({
        success: false,
        message: "Product ID is required",
      });
      return;
    }

    const requestedQuantity = Number(quantity);

    if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1) {
      res.status(400).json({
        success: false,
        message: "Quantity must be a positive integer",
      });
      return;
    }

    // Check whether product exists and is active
    const products = await db.orm.public.Product
      .where({ id: String(productId), isActive: true })
      .limit(1)
      .all();

    if (products.length === 0) {
      res.status(404).json({
        success: false,
        message: "Product not found or unavailable",
      });
      return;
    }

    const product = products[0];

    // Check available stock
    if (product.stock < requestedQuantity) {
      res.status(400).json({
        success: false,
        message: "Insufficient product stock",
      });
      return;
    }

    // Find customer's cart
    let carts = await db.orm.public.Cart
      .where({ userId })
      .limit(1)
      .all();

    // Create cart if it doesn't exist
    if (carts.length === 0) {
      const newCart = await db.orm.public.Cart.create({
        userId,
      });

      carts = [newCart];
    }

    const cart = carts[0];

    // Check whether product is already in cart
    const existingItems = await db.orm.public.CartItem
      .where({
        cartId: cart.id,
        productId: String(productId),
      })
      .limit(1)
      .all();

    let cartItem;

    if (existingItems.length > 0) {
      const existingItem = existingItems[0];
      const newQuantity = existingItem.quantity + requestedQuantity;

      if (newQuantity > product.stock) {
        res.status(400).json({
          success: false,
          message: "Requested quantity exceeds available stock",
        });
        return;
      }

      await db.orm.public.CartItem
        .where({ id: existingItem.id })
        .update({ quantity: newQuantity });

      const updatedItems = await db.orm.public.CartItem
        .where({ id: existingItem.id })
        .limit(1)
        .all();

      cartItem = updatedItems[0];
    } else {
      cartItem = await db.orm.public.CartItem.create({
        cartId: cart.id,
        productId: String(productId),
        quantity: requestedQuantity,
      });
    }

    res.status(201).json({
      success: true,
      message: "Product added to cart successfully",
      data: cartItem,
    });
  } catch (error) {
    console.error("Add to cart error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add product to cart",
    });
  }
});

// PUT /api/cart/:itemId
router.put("/:itemId", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const { itemId } = req.params;
    const { quantity } = req.body;

    // Validate quantity
    const newQuantity = Number(quantity);

    if (!Number.isInteger(newQuantity) || newQuantity < 1) {
      res.status(400).json({
        success: false,
        message: "Quantity must be a positive integer",
      });
      return;
    }

    // Find customer's cart
    const carts = await db.orm.public.Cart
      .where({ userId })
      .limit(1)
      .all();

    if (carts.length === 0) {
      res.status(404).json({
        success: false,
        message: "Cart not found",
      });
      return;
    }

    const cart = carts[0];

    // Find cart item belonging to this customer
    const items = await db.orm.public.CartItem
      .where({
        id: itemId,
        cartId: cart.id,
      })
      .limit(1)
      .all();

    if (items.length === 0) {
      res.status(404).json({
        success: false,
        message: "Cart item not found",
      });
      return;
    }

    const item = items[0];

    // Check product stock
    const products = await db.orm.public.Product
      .where({ id: item.productId, isActive: true })
      .limit(1)
      .all();

    if (products.length === 0) {
      res.status(404).json({
        success: false,
        message: "Product is no longer available",
      });
      return;
    }

    if (newQuantity > products[0].stock) {
      res.status(400).json({
        success: false,
        message: "Requested quantity exceeds available stock",
      });
      return;
    }

    // Update cart item
    await db.orm.public.CartItem
      .where({ id: item.id })
      .update({ quantity: newQuantity });

    const updatedItems = await db.orm.public.CartItem
      .where({ id: item.id })
      .limit(1)
      .all();

    res.json({
      success: true,
      message: "Cart item quantity updated successfully",
      data: updatedItems[0],
    });
  } catch (error) {
    console.error("Cart update error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update cart item",
    });
  }
});

// DELETE /api/cart/:itemId
router.delete("/:itemId", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const { itemId } = req.params;

    // Find customer's cart
    const carts = await db.orm.public.Cart
      .where({ userId })
      .limit(1)
      .all();

    if (carts.length === 0) {
      res.status(404).json({
        success: false,
        message: "Cart not found",
      });
      return;
    }

    const cart = carts[0];

    // Find item belonging to customer's cart
    const items = await db.orm.public.CartItem
      .where({
        id: itemId,
        cartId: cart.id,
      })
      .limit(1)
      .all();

    if (items.length === 0) {
      res.status(404).json({
        success: false,
        message: "Cart item not found",
      });
      return;
    }

    // Delete cart item
    await db.orm.public.CartItem
      .where({ id: itemId })
      .delete();

    res.json({
      success: true,
      message: "Product removed from cart successfully",
    });
  } catch (error) {
    console.error("Remove cart item error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to remove product from cart",
    });
  }
});

// DELETE /api/cart
router.delete("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    // Find customer's cart
    const carts = await db.orm.public.Cart
      .where({ userId })
      .limit(1)
      .all();

    if (carts.length === 0) {
      res.json({
        success: true,
        message: "Cart is already empty",
      });
      return;
    }

    const cart = carts[0];

    // Find all cart items
    const items = await db.orm.public.CartItem
      .where({ cartId: cart.id })
      .limit(100)
      .all();

    // Delete all cart items
    for (const item of items) {
      await db.orm.public.CartItem
        .where({ id: item.id })
        .delete();
    }

    res.json({
      success: true,
      message: "Cart cleared successfully",
    });
  } catch (error) {
    console.error("Clear cart error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to clear cart",
    });
  }
});

export default router;
