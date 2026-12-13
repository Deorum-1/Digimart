import { Router } from "express";
import { db } from "../prisma/db.js";
import {
  authenticate,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import {
  effectiveNgnPrice,
  getLatestUsdNgnRate,
} from "../utils/pricing.js";

const router = Router();




 // GET /api/cart
router.get("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const carts = await db.orm.public.Cart
      .where({ userId })
      .limit(1)
      .all();

    if (carts.length === 0) {
      res.json({
        success: true,
        message: "Cart fetched successfully",
        data: {
          items: [],
          totalItems: 0,
          totalAmount: 0,
        },
      });
      return;
    }

    const cart = carts[0];

    const cartItems = await db.orm.public.CartItem
      .where({ cartId: cart.id })
      .limit(100)
      .all();

    const usdRate = await getLatestUsdNgnRate();

    const items = await Promise.all(
      cartItems.map(async (item) => {
        const products = await db.orm.public.Product
          .where({ id: item.productId })
          .limit(1)
          .all();

        const product = products[0];

        if (!product) {
          return null;
        }

        const unitPrice = effectiveNgnPrice(product, usdRate);
        const subtotal = unitPrice * item.quantity;

        return {
          id: item.id,
          cartItemId: item.id,
          productId: product.id,
          name: product.name,
          imageUrl: product.imageUrl,
          price: unitPrice,
          stock: product.stock,
          quantity: item.quantity,
          subtotal,
          isAvailable: product.isActive && product.stock > 0,
        };
      })
    );

    const validItems = items.filter((item) => item !== null);

    const totalItems = validItems.reduce(
      (total, item) => total + item.quantity,
      0
    );

    const totalAmount = validItems.reduce(
      (total, item) => total + item.subtotal,
      0
    );

    res.json({
      success: true,
      message: "Cart fetched successfully",
      data: {
        cartId: cart.id,
        items: validItems,
        totalItems,
        totalAmount,
        currency: "NGN",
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

    if (!productId) {
      res.status(400).json({
        success: false,
        message: "Product ID is required",
      });
      return;
    }

    const requestedQuantity = Number(quantity);

    if (
      !Number.isInteger(requestedQuantity) ||
      requestedQuantity < 1
    ) {
      res.status(400).json({
        success: false,
        message: "Quantity must be a positive integer",
      });
      return;
    }

    const result = await db.transaction(async (tx) => {
      // Lock product while checking stock
      const products = await tx.orm.public.Product
        .where({
          id: String(productId),
          isActive: true,
        })
        .forUpdate()
        .limit(1)
        .all();

      if (products.length === 0) {
        throw new Error("PRODUCT_NOT_FOUND");
      }

      const product = products[0];

      // Find or create customer's cart
      let carts = await tx.orm.public.Cart
        .where({ userId })
        .limit(1)
        .all();

      if (carts.length === 0) {
        const newCart = await tx.orm.public.Cart.create({
          userId,
        });

        carts = [newCart];
      }

      const cart = carts[0];

      // Find existing cart item
      const existingItems = await tx.orm.public.CartItem
        .where({
          cartId: cart.id,
          productId: product.id,
        })
        .limit(1)
        .all();

      const existingItem = existingItems[0];

      const newQuantity =
        (existingItem?.quantity ?? 0) + requestedQuantity;

      // Validate total requested quantity
      if (newQuantity > product.stock) {
        throw new Error("INSUFFICIENT_STOCK");
      }

      let cartItem;

      if (existingItem) {
        cartItem = await tx.orm.public.CartItem
          .where({ id: existingItem.id })
          .update({ quantity: newQuantity });
      } else {
        cartItem = await tx.orm.public.CartItem.create({
          cartId: cart.id,
          productId: product.id,
          quantity: requestedQuantity,
        });
      }

      return cartItem;
    });

    res.status(201).json({
      success: true,
      message: "Product added to cart successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "PRODUCT_NOT_FOUND") {
        res.status(404).json({
          success: false,
          message: "Product not found or unavailable",
        });
        return;
      }

      if (error.message === "INSUFFICIENT_STOCK") {
        res.status(400).json({
          success: false,
          message: "Requested quantity exceeds available stock",
        });
        return;
      }
    }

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

    const newQuantity = Number(quantity);

    if (!Number.isInteger(newQuantity) || newQuantity < 1) {
      res.status(400).json({
        success: false,
        message: "Quantity must be a positive integer",
      });
      return;
    }

    const updatedItem = await db.transaction(async (tx) => {
      // Lock the user's cart first
      const carts = await tx.orm.public.Cart
        .where({ userId })
        .forUpdate()
        .limit(1)
        .all();

      if (carts.length === 0) {
        throw new Error("CART_NOT_FOUND");
      }

      const cart = carts[0];

      // Lock the cart item
      const items = await tx.orm.public.CartItem
        .where({ id: itemId, cartId: cart.id })
        .forUpdate()
        .limit(1)
        .all();

      if (items.length === 0) {
        throw new Error("ITEM_NOT_FOUND");
      }

      const item = items[0];

      // Lock the product
      const products = await tx.orm.public.Product
        .where({ id: item.productId, isActive: true })
        .forUpdate()
        .limit(1)
        .all();

      if (products.length === 0) {
        throw new Error("PRODUCT_UNAVAILABLE");
      }

      if (newQuantity > products[0].stock) {
        throw new Error("INSUFFICIENT_STOCK");
      }

      return await tx.orm.public.CartItem
        .where({ id: item.id })
        .update({ quantity: newQuantity });
    });

    res.json({
      success: true,
      message: "Cart item quantity updated successfully",
      data: updatedItem,
    });
  } catch (error) {
    if (error instanceof Error) {
      const errors: Record<string, { status: number; message: string }> = {
        CART_NOT_FOUND: {
          status: 404,
          message: "Cart not found",
        },
        ITEM_NOT_FOUND: {
          status: 404,
          message: "Cart item not found",
        },
        PRODUCT_UNAVAILABLE: {
          status: 404,
          message: "Product is no longer available",
        },
        INSUFFICIENT_STOCK: {
          status: 400,
          message: "Requested quantity exceeds available stock",
        },
      };

      const knownError = errors[error.message];

      if (knownError) {
        res.status(knownError.status).json({
          success: false,
          message: knownError.message,
        });
        return;
      }
    }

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

    await db.transaction(async (tx) => {
      const carts = await tx.orm.public.Cart
        .where({ userId })
        .forUpdate()
        .limit(1)
        .all();

      if (carts.length === 0) {
        throw new Error("CART_NOT_FOUND");
      }

      const cart = carts[0];

      const items = await tx.orm.public.CartItem
        .where({ id: itemId, cartId: cart.id })
        .forUpdate()
        .limit(1)
        .all();

      if (items.length === 0) {
        throw new Error("ITEM_NOT_FOUND");
      }

      await tx.orm.public.CartItem
        .where({ id: itemId })
        .delete();
    });

    res.json({
      success: true,
      message: "Product removed from cart successfully",
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "CART_NOT_FOUND") {
        res.status(404).json({
          success: false,
          message: "Cart not found",
        });
        return;
      }

      if (error.message === "ITEM_NOT_FOUND") {
        res.status(404).json({
          success: false,
          message: "Cart item not found",
        });
        return;
      }
    }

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

    await db.transaction(async (tx) => {
      const carts = await tx.orm.public.Cart
        .where({ userId })
        .forUpdate()
        .limit(1)
        .all();

      if (carts.length === 0) {
        return;
      }

      const cart = carts[0];

      const items = await tx.orm.public.CartItem
        .where({ cartId: cart.id })
        .all();

      for (const item of items) {
        await tx.orm.public.CartItem
          .where({ id: item.id })
          .delete();
      }
    });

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
