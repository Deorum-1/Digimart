import { Router } from "express";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";

const router = Router();

const getBusinessForUser = async (businessId: string, userId: string) =>
  db.orm.public.BusinessMember
    .where({ businessId, userId, status: "ACTIVE" })
    .first();

router.post("/businesses", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const {
      legalName,
      tradingName,
      registrationNumber,
      industry,
      companySize,
      businessType,
      email,
      phone,
      website,
      registeredAddress,
      operationalAddress,
    } = req.body;
    if (
      typeof legalName !== "string" ||
      !legalName.trim() ||
      typeof email !== "string" ||
      !email.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Legal name and official email are required",
      });
      return;
    }

    const business = await db.transaction(async (tx) => {
      const created = await tx.orm.public.Business.create({
        legalName: legalName.trim(),
        tradingName: tradingName ?? null,
        registrationNumber: registrationNumber ?? null,
        industry: industry ?? null,
        companySize: companySize ?? null,
        businessType: businessType ?? null,
        email: email.trim().toLowerCase(),
        phone: phone ?? null,
        website: website ?? null,
        status: "PENDING",
        verificationStatus: "NOT_SUBMITTED",
        registeredAddress: registeredAddress ?? null,
        operationalAddress: operationalAddress ?? null,
      });
      await tx.orm.public.BusinessMember.create({
        businessId: created.id,
        userId: authReq.user!.userId,
        role: "OWNER",
        status: "ACTIVE",
      });
      return created;
    });

    res.status(201).json({
      success: true,
      message: "Business account registered",
      data: business,
    });
  } catch (error) {
    console.error("Register business error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to register business",
    });
  }
});

router.get("/businesses/mine", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const memberships = await db.orm.public.BusinessMember
      .where({ userId: authReq.user!.userId, status: "ACTIVE" })
      .all();
    const businesses = [];
    for (const membership of memberships) {
      const business = await db.orm.public.Business
        .where({ id: membership.businessId })
        .first();
      if (business) {
        businesses.push({ ...business, membershipRole: membership.role });
      }
    }
    res.json({
      success: true,
      message: "Business accounts fetched",
      data: businesses,
    });
  } catch (error) {
    console.error("Fetch business accounts error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch business accounts",
    });
  }
});

router.get("/businesses/:businessId/dashboard", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership) {
      res.status(403).json({
        success: false,
        message: "You cannot access this business",
      });
      return;
    }

    const [rfqs, addresses] = await Promise.all([
      db.orm.public.Rfq
        .where({ businessId: req.params.businessId })
        .all(),
      db.orm.public.BusinessAddress
        .where({ businessId: req.params.businessId })
        .all(),
    ]);
    const openRfqs = rfqs.filter((rfq) =>
      ["SUBMITTED", "CLARIFICATION", "QUOTED"].includes(rfq.status),
    ).length;
    res.json({
      success: true,
      message: "Business dashboard fetched",
      data: {
        totalRfqs: rfqs.length,
        openRfqs,
        addressCount: addresses.length,
        membershipRole: membership.role,
      },
    });
  } catch (error) {
    console.error("Fetch business dashboard error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch business dashboard",
    });
  }
});

router.get("/businesses/:businessId/addresses", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership) {
      res.status(403).json({ success: false, message: "You cannot access this business" });
      return;
    }
    const addresses = await db.orm.public.BusinessAddress
      .where({ businessId: req.params.businessId })
      .all();
    res.json({
      success: true,
      message: "Business addresses fetched",
      data: addresses,
    });
  } catch (error) {
    console.error("Fetch business addresses error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch business addresses" });
  }
});

router.post("/businesses/:businessId/addresses", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership || !["OWNER", "APPROVER", "BUYER"].includes(membership.role)) {
      res.status(403).json({ success: false, message: "You cannot manage business addresses" });
      return;
    }
    const { label, fullName, phone, street, city, state, postalCode, country, isDefault } =
      req.body;
    if (
      typeof label !== "string" || !label.trim() ||
      typeof fullName !== "string" || !fullName.trim() ||
      typeof phone !== "string" || !phone.trim() ||
      typeof street !== "string" || !street.trim() ||
      typeof city !== "string" || !city.trim() ||
      typeof state !== "string" || !state.trim()
    ) {
      res.status(400).json({
        success: false,
        message: "Address label, contact, street, city and state are required",
      });
      return;
    }
    const address = await db.orm.public.BusinessAddress.create({
      businessId: req.params.businessId,
      label: label.trim(),
      fullName: fullName.trim(),
      phone: phone.trim(),
      street: street.trim(),
      city: city.trim(),
      state: state.trim(),
      postalCode: postalCode ?? null,
      country: typeof country === "string" ? country.trim() : "Nigeria",
      isDefault: isDefault === true,
    });
    res.status(201).json({
      success: true,
      message: "Business address created",
      data: address,
    });
  } catch (error) {
    console.error("Create business address error:", error);
    res.status(500).json({ success: false, message: "Failed to create business address" });
  }
});

router.post("/businesses/:businessId/members", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const ownerMembership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!ownerMembership || ownerMembership.role !== "OWNER") {
      res.status(403).json({
        success: false,
        message: "Only the business owner can add members",
      });
      return;
    }

    const { userId, role } = req.body;
    if (
      typeof userId !== "string" ||
      !userId ||
      !["EMPLOYEE", "APPROVER", "BUYER", "OWNER"].includes(role)
    ) {
      res.status(400).json({
        success: false,
        message: "User and a valid business role are required",
      });
      return;
    }
    const membership = await db.orm.public.BusinessMember.create({
      businessId: req.params.businessId,
      userId,
      role,
      status: "ACTIVE",
    });
    res.status(201).json({
      success: true,
      message: "Business member added",
      data: membership,
    });
  } catch (error) {
    console.error("Add business member error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to add business member",
    });
  }
});

router.post("/rfqs", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const { businessId, title, description, expiresAt, items } = req.body;
    if (
      typeof businessId !== "string" ||
      !businessId ||
      typeof title !== "string" ||
      !title.trim() ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      res.status(400).json({
        success: false,
        message: "Business, title and at least one RFQ item are required",
      });
      return;
    }

    const membership = await getBusinessForUser(
      businessId,
      authReq.user!.userId,
    );
    if (!membership) {
      res.status(403).json({
        success: false,
        message: "You are not an active member of this business",
      });
      return;
    }

    const rfq = await db.transaction(async (tx) => {
      const created = await tx.orm.public.Rfq.create({
        businessId,
        requestedBy: authReq.user!.userId,
        rfqNumber: `RFQ-${Date.now()}-${authReq.user!.userId.slice(0, 8)}`,
        status: "SUBMITTED",
        title: title.trim(),
        description: description ?? null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      });
      for (const item of items) {
        if (
          typeof item.name !== "string" ||
          !item.name.trim() ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0
        ) {
          throw new Error("INVALID_RFQ_ITEM");
        }
        await tx.orm.public.RfqItem.create({
          rfqId: created.id,
          productId: typeof item.productId === "string" ? item.productId : null,
          name: item.name.trim(),
          sku: item.sku ?? null,
          quantity: item.quantity,
          specification: item.specification ?? null,
        });
      }
      return created;
    });

    res.status(201).json({
      success: true,
      message: "RFQ created",
      data: rfq,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVALID_RFQ_ITEM") {
      res.status(400).json({
        success: false,
        message: "RFQ item name and positive quantity are required",
      });
      return;
    }
    console.error("Create RFQ error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create RFQ",
    });
  }
});

router.get("/rfqs/mine", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const memberships = await db.orm.public.BusinessMember
      .where({ userId: authReq.user!.userId, status: "ACTIVE" })
      .all();
    const businessIds = new Set(memberships.map((membership) => membership.businessId));
    const allRfqs = await db.orm.public.Rfq.limit(500).all();
    const rfqs = allRfqs.filter((rfq) => businessIds.has(rfq.businessId));
    res.json({
      success: true,
      message: "RFQs fetched",
      data: rfqs,
    });
  } catch (error) {
    console.error("Fetch RFQs error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch RFQs" });
  }
});

router.post("/rfqs/:id/quotes", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const rfq = await db.orm.public.Rfq
      .where({ id: req.params.id })
      .first();
    if (!rfq) {
      res.status(404).json({ success: false, message: "RFQ not found" });
      return;
    }
    const { quoteNumber, expiresAt, deliveryCost, taxAmount, notes, items } =
      req.body;
    if (
      typeof quoteNumber !== "string" ||
      !quoteNumber.trim() ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      res.status(400).json({
        success: false,
        message: "Quote number and at least one quote item are required",
      });
      return;
    }

    const quote = await db.transaction(async (tx) => {
      const created = await tx.orm.public.Quote.create({
        rfqId: rfq.id,
        quoteNumber: quoteNumber.trim().toUpperCase(),
        status: "DRAFT",
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        deliveryCost: Number(deliveryCost ?? 0).toFixed(2),
        taxAmount: Number(taxAmount ?? 0).toFixed(2),
        notes: notes ?? null,
      });
      for (const item of items) {
        const unitPrice = Number(item.unitPrice);
        const quantity = Number(item.quantity);
        if (
          typeof item.rfqItemId !== "string" ||
          !Number.isFinite(unitPrice) ||
          unitPrice < 0 ||
          !Number.isInteger(quantity) ||
          quantity <= 0
        ) {
          throw new Error("INVALID_QUOTE_ITEM");
        }
        await tx.orm.public.QuoteItem.create({
          quoteId: created.id,
          rfqItemId: item.rfqItemId,
          unitPrice: unitPrice.toFixed(2),
          quantity,
          discount: Number(item.discount ?? 0).toFixed(2),
          taxAmount: Number(item.taxAmount ?? 0).toFixed(2),
        });
      }
      await tx.orm.public.Rfq
        .where({ id: rfq.id })
        .update({ status: "QUOTED" });
      return created;
    });

    res.status(201).json({
      success: true,
      message: "Quote created",
      data: quote,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVALID_QUOTE_ITEM") {
      res.status(400).json({
        success: false,
        message: "Quote item RFQ reference, positive quantity and valid price are required",
      });
      return;
    }
    console.error("Create quote error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create quote",
    });
  }
});

router.patch("/quotes/:id/status", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const quote = await db.orm.public.Quote
      .where({ id: req.params.id })
      .first();
    if (!quote) {
      res.status(404).json({ success: false, message: "Quote not found" });
      return;
    }
    const rfq = await db.orm.public.Rfq
      .where({ id: quote.rfqId })
      .first();
    if (!rfq) {
      res.status(404).json({ success: false, message: "RFQ not found" });
      return;
    }
    if (authReq.user!.role !== "ADMIN") {
      const membership = await getBusinessForUser(
        rfq.businessId,
        authReq.user!.userId,
      );
      if (!membership || !["OWNER", "APPROVER", "BUYER"].includes(membership.role)) {
        res.status(403).json({
          success: false,
          message: "You cannot change this quote",
        });
        return;
      }
    }
    const { status } = req.body;
    if (!["SENT", "ACCEPTED", "REJECTED", "EXPIRED", "CANCELLED"].includes(status)) {
      res.status(400).json({ success: false, message: "Invalid quote status" });
      return;
    }
    const updated = await db.orm.public.Quote
      .where({ id: quote.id })
      .update({ status });
    res.json({
      success: true,
      message: "Quote status updated",
      data: updated,
    });
  } catch (error) {
    console.error("Update quote status error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update quote",
    });
  }
});

export default router;
