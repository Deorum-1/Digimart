
import { Router } from "express";
import { db } from "../prisma/db.js";
import {
  authenticate,
  type AuthRequest,
} from "../middleware/auth.middleware.js";

const router = Router();


// GET /api/reviews/product/:productId
// Get paginated product reviews and rating statistics
router.get("/product/:productId", async (req, res) => {
  try {
    const { productId } = req.params;

    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50
    ) {
      res.status(400).json({
        success: false,
        message: "Page must be positive and limit must be between 1 and 50",
      });
      return;
    }

    const offset = (page - 1) * limit;

    // Fetch reviews for the requested page
    const reviews = await db.orm.public.Review
      .where({ productId })
      .orderBy([
        (review) => review.createdAt.desc(),
        (review) => review.id.desc(),
      ])
      .limit(limit)
      .offset(offset)
      .all();

    // Get total reviews and average rating
    const stats = await db.orm.public.Review
      .where({ productId })
      .aggregate((agg) => ({
        total: agg.count(),
        average: agg.avg("rating"),
      }));

    // Count reviews for each rating
    const ratingGroups = await db.orm.public.Review
      .where({ productId })
      .groupBy("rating")
      .aggregate((agg) => ({
        count: agg.count(),
      }));

    const ratingDistribution: Record<number, number> = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };

    for (const group of ratingGroups) {
      ratingDistribution[group.rating] = group.count;
    }

    // Attach reviewer information
    const reviewData = await Promise.all(
      reviews.map(async (review) => {
        const users = await db.orm.public.User
          .where({ id: review.userId })
          .limit(1)
          .all();

        return {
          id: review.id,
          rating: review.rating,
          comment: review.comment,
          createdAt: review.createdAt,
          user:
            users.length > 0
              ? {
                  firstName: users[0].firstName,
                  lastName: users[0].lastName,
                }
              : null,
        };
      })
    );

    const totalReviews = stats.total;
    const totalPages = Math.ceil(totalReviews / limit);

    const averageRating =
      stats.average === null
        ? 0
        : Number(stats.average.toFixed(1));

    res.json({
      success: true,
      message: "Product reviews fetched successfully",
      data: {
        reviews: reviewData,
        pagination: {
          currentPage: page,
          limit,
          totalReviews,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1 && totalPages > 0,
        },
        averageRating,
        ratingDistribution,
      },
    });
  } catch (error) {
    console.error("Fetch reviews error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch product reviews",
    });
  }
});

// POST /api/reviews
// Create a product review
router.post("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const { productId, rating, comment } = req.body;

    if (!productId) {
      res.status(400).json({
        success: false,
        message: "Product ID is required",
      });
      return;
    }

    const numericRating = Number(rating);

    if (
      !Number.isInteger(numericRating) ||
      numericRating < 1 ||
      numericRating > 5
    ) {
      res.status(400).json({
        success: false,
        message: "Rating must be an integer between 1 and 5",
      });
      return;
    }

    if (
      comment !== undefined &&
      comment !== null &&
      typeof comment !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Comment must be a string",
      });
      return;
    }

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

    // Check whether the customer has purchased this product
    // through a successfully paid order.
    const orders = await db.orm.public.Order
      .where({ userId })
      .limit(100)
      .all();

    let hasPurchased = false;

    for (const order of orders) {
      const payments = await db.orm.public.Payment
        .where({ orderId: order.id, status: "SUCCESS" })
        .limit(1)
        .all();

      if (payments.length === 0) {
        continue;
      }

      const orderItems = await db.orm.public.OrderItem
        .where({
          orderId: order.id,
          productId: String(productId),
        })
        .limit(1)
        .all();

      if (orderItems.length > 0) {
        hasPurchased = true;
        break;
      }
    }

    if (!hasPurchased) {
      res.status(403).json({
        success: false,
        message: "You can only review products you have purchased and paid for",
      });
      return;
    }

    const existingReviews = await db.orm.public.Review
      .where({
        userId,
        productId: String(productId),
      })
      .limit(1)
      .all();

    if (existingReviews.length > 0) {
      res.status(409).json({
        success: false,
        message: "You have already reviewed this product",
      });
      return;
    }

    const review = await db.orm.public.Review.create({
      userId,
      productId: String(productId),
      rating: numericRating,
      comment: comment?.trim() || null,
    });

    res.status(201).json({
      success: true,
      message: "Product review submitted successfully",
      data: review,
    });
  } catch (error) {
    console.error("Create review error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to submit product review",
    });
  }
});

// PUT /api/reviews/:reviewId
// Update your own review
router.put("/:reviewId", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const { reviewId } = req.params;
    const { rating, comment } = req.body;

    if (rating === undefined && comment === undefined) {
      res.status(400).json({
        success: false,
        message: "Provide a rating or comment to update",
      });
      return;
    }

    if (
      rating !== undefined &&
      (!Number.isInteger(Number(rating)) ||
        Number(rating) < 1 ||
        Number(rating) > 5)
    ) {
      res.status(400).json({
        success: false,
        message: "Rating must be an integer between 1 and 5",
      });
      return;
    }

    if (
      comment !== undefined &&
      comment !== null &&
      typeof comment !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Comment must be a string",
      });
      return;
    }

    const reviews = await db.orm.public.Review
      .where({ id: reviewId, userId })
      .limit(1)
      .all();

    if (reviews.length === 0) {
      res.status(404).json({
        success: false,
        message: "Review not found",
      });
      return;
    }

    const updateData: {
      rating?: number;
      comment?: string | null;
    } = {};

    if (rating !== undefined) {
      updateData.rating = Number(rating);
    }

    if (comment !== undefined) {
      updateData.comment = comment?.trim() || null;
    }

    const updatedReview = await db.orm.public.Review
      .where({ id: reviewId, userId })
      .update(updateData);

    res.json({
      success: true,
      message: "Review updated successfully",
      data: updatedReview,
    });
  } catch (error) {
    console.error("Update review error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update review",
    });
  }
});

// DELETE /api/reviews/:reviewId
// Delete your own review
router.delete("/:reviewId", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const { reviewId } = req.params;

    const reviews = await db.orm.public.Review
      .where({ id: reviewId, userId })
      .limit(1)
      .all();

    if (reviews.length === 0) {
      res.status(404).json({
        success: false,
        message: "Review not found",
      });
      return;
    }

    await db.orm.public.Review
      .where({ id: reviewId, userId })
      .delete();

    res.json({
      success: true,
      message: "Review deleted successfully",
    });
  } catch (error) {
    console.error("Delete review error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete review",
    });
  }
});

export default router;

