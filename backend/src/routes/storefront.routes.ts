import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";
import { databasePool } from "../prisma/pg.js";

const router = Router();

router.get("/home", async (_req, res) => {
  try {
    const [categories, manufacturers, products, banners, faqs] =
      await Promise.all([
        databasePool
          .query(`SELECT * FROM "Category" WHERE "isActive" = true LIMIT 20`)
          .then((result) => result.rows),
        databasePool
          .query(`SELECT * FROM "Manufacturer" WHERE "isActive" = true LIMIT 20`)
          .then((result) => result.rows),
        databasePool
          .query(`SELECT * FROM "Product" WHERE "isActive" = true LIMIT 20`)
          .then((result) => result.rows),
        databasePool
          .query(`SELECT * FROM "PromotionalBanner" WHERE "isActive" = true LIMIT 20`)
          .then((result) => result.rows),
        databasePool
          .query(`SELECT * FROM "Faq" WHERE "isPublished" = true LIMIT 10`)
          .then((result) => result.rows),
      ]);

    res.json({
      success: true,
      message: "Storefront homepage fetched",
      data: {
        categories,
        manufacturers,
        featuredProducts: products,
        banners,
        faqs,
      },
    });
  } catch (error) {
    console.error("Fetch storefront home error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch storefront homepage",
    });
  }
});

router.get("/banners", async (_req, res) => {
  try {
    const now = Date.now();
    const banners = await db.orm.public.PromotionalBanner
      .where({ isActive: true })
      .limit(50)
      .all();
    const active = banners.filter((banner) =>
      (!banner.startAt || banner.startAt.getTime() <= now) &&
      (!banner.endAt || banner.endAt.getTime() >= now),
    );
    active.sort((a, b) => a.sortOrder - b.sortOrder);
    res.json({
      success: true,
      message: "Promotional banners fetched",
      data: active,
    });
  } catch (error) {
    console.error("Fetch storefront banners error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch promotional banners",
    });
  }
});

router.get("/faqs", async (_req, res) => {
  try {
    const faqs = await db.orm.public.Faq
      .where({ isPublished: true })
      .limit(100)
      .all();
    faqs.sort((a, b) =>
      a.category.localeCompare(b.category) ||
      a.sortOrder - b.sortOrder,
    );
    res.json({
      success: true,
      message: "FAQs fetched",
      data: faqs,
    });
  } catch (error) {
    console.error("Fetch FAQs error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch FAQs" });
  }
});

router.get("/pages/:slug", async (req, res) => {
  try {
    const page = await db.orm.public.ContentPage
      .where({ slug: req.params.slug, status: "PUBLISHED" })
      .first();
    if (!page) {
      res.status(404).json({ success: false, message: "Page not found" });
      return;
    }
    res.json({
      success: true,
      message: "Content page fetched",
      data: page,
    });
  } catch (error) {
    console.error("Fetch content page error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch content page" });
  }
});

router.post("/newsletter/subscribe", async (req, res) => {
  try {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({
        success: false,
        message: "A valid email address is required",
      });
      return;
    }
    const existing = await db.orm.public.NewsletterSubscription
      .where({ email })
      .first();
    const subscription = existing
      ? await db.orm.public.NewsletterSubscription
          .where({ id: existing.id })
          .update({ unsubscribedAt: null, consentAt: new Date() })
      : await db.orm.public.NewsletterSubscription.create({
          email,
          consentAt: new Date(),
        });
    if (!subscription) {
      res.status(500).json({
        success: false,
        message: "Failed to save newsletter subscription",
      });
      return;
    }
    res.status(existing ? 200 : 201).json({
      success: true,
      message: "Newsletter subscription saved",
      data: { email: subscription.email },
    });
  } catch (error) {
    console.error("Newsletter subscribe error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to save newsletter subscription",
    });
  }
});

router.post("/newsletter/unsubscribe", async (req, res) => {
  try {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    if (!email) {
      res.status(400).json({ success: false, message: "Email is required" });
      return;
    }
    const existing = await db.orm.public.NewsletterSubscription
      .where({ email })
      .first();
    if (existing) {
      await db.orm.public.NewsletterSubscription
        .where({ id: existing.id })
        .update({ unsubscribedAt: new Date() });
    }
    res.json({
      success: true,
      message: "If subscribed, the email has been unsubscribed",
    });
  } catch (error) {
    console.error("Newsletter unsubscribe error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to unsubscribe",
    });
  }
});

router.post("/admin/banners", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { title, subtitle, imageUrl, linkUrl, sortOrder, isActive, startAt, endAt } =
      req.body;
    if (typeof title !== "string" || !title.trim() ||
        typeof imageUrl !== "string" || !imageUrl.trim()) {
      res.status(400).json({
        success: false,
        message: "Banner title and image URL are required",
      });
      return;
    }
    const banner = await db.orm.public.PromotionalBanner.create({
      title: title.trim(),
      subtitle: subtitle ?? null,
      imageUrl: imageUrl.trim(),
      linkUrl: linkUrl ?? null,
      sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
      isActive: typeof isActive === "boolean" ? isActive : true,
      startAt: startAt ? new Date(startAt) : null,
      endAt: endAt ? new Date(endAt) : null,
    });
    res.status(201).json({
      success: true,
      message: "Promotional banner created",
      data: banner,
    });
  } catch (error) {
    console.error("Create banner error:", error);
    res.status(500).json({ success: false, message: "Failed to create banner" });
  }
});

router.post("/admin/faqs", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { question, answer, category, sortOrder, isPublished } = req.body;
    if (
      typeof question !== "string" ||
      !question.trim() ||
      typeof answer !== "string" ||
      !answer.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "FAQ question and answer are required",
      });
      return;
    }
    const faq = await db.orm.public.Faq.create({
      question: question.trim(),
      answer: answer.trim(),
      category: typeof category === "string" ? category.trim().toUpperCase() : "GENERAL",
      sortOrder: Number.isInteger(sortOrder) ? sortOrder : 0,
      isPublished: typeof isPublished === "boolean" ? isPublished : true,
    });
    res.status(201).json({
      success: true,
      message: "FAQ created",
      data: faq,
    });
  } catch (error) {
    console.error("Create FAQ error:", error);
    res.status(500).json({ success: false, message: "Failed to create FAQ" });
  }
});

router.post("/admin/pages", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { slug, title, content, seoTitle, seoDescription, status } = req.body;
    if (
      typeof slug !== "string" ||
      !slug.trim() ||
      typeof title !== "string" ||
      !title.trim() ||
      typeof content !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Page slug, title and content are required",
      });
      return;
    }
    const normalizedStatus =
      status === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
    const page = await db.orm.public.ContentPage.create({
      slug: slug.trim().toLowerCase(),
      title: title.trim(),
      content,
      seoTitle: seoTitle ?? null,
      seoDescription: seoDescription ?? null,
      status: normalizedStatus,
      publishedAt: normalizedStatus === "PUBLISHED" ? new Date() : null,
    });
    res.status(201).json({
      success: true,
      message: "Content page created",
      data: page,
    });
  } catch (error) {
    console.error("Create content page error:", error);
    res.status(500).json({ success: false, message: "Failed to create content page" });
  }
});

export default router;
