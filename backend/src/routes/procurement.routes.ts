import { Router } from "express";
import {
  authenticate,
  authorize,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";
import { logAdminActivity } from "../utils/admin-activity-log.js";
import { createHash, randomBytes } from "node:crypto";

const router = Router();

const getBusinessForUser = async (businessId: string, userId: string) =>
  db.orm.public.BusinessMember
    .where({ businessId, userId, status: "ACTIVE" })
    .first();

const notifyUser = async (userId: string, type: string, title: string, body: string) => {
  try {
    await db.orm.public.Notification.create({ userId, type, title, body });
  } catch (error) {
    console.error("Create notification error:", error);
  }
};

const getBusinessOwnerIds = async (businessId: string) => {
  const owners = await db.orm.public.BusinessMember
    .where({ businessId, role: "OWNER", status: "ACTIVE" })
    .all();
  return owners.map((owner) => owner.userId);
};

const logBusinessActivity = async (
  actingUserId: string | null,
  action: string,
  businessId: string,
  description: string,
) => {
  await logAdminActivity({
    adminId: actingUserId,
    action,
    resourceType: "BUSINESS",
    resourceId: businessId,
    description,
  });
};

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

router.post("/businesses/:businessId/verification", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership || membership.role !== "OWNER") {
      res.status(403).json({
        success: false,
        message: "Only the business owner can submit verification",
      });
      return;
    }
    const business = await db.orm.public.Business
      .where({ id: req.params.businessId })
      .first();
    if (!business) {
      res.status(404).json({ success: false, message: "Business not found" });
      return;
    }
    const updated = await db.orm.public.Business
      .where({ id: business.id })
      .update({
        verificationStatus: "SUBMITTED",
        verificationSubmittedAt: new Date(),
        verificationReviewedAt: null,
        verificationNote: null,
      });
    for (const ownerId of await getBusinessOwnerIds(business.id)) {
      await notifyUser(
        ownerId,
        "BUSINESS_VERIFICATION",
        "Verification submitted",
        "Your business verification application has been submitted for review.",
      );
    }
    await logBusinessActivity(
      authReq.user!.userId,
      "BUSINESS_VERIFICATION_SUBMITTED",
      business.id,
      "Business verification submitted for review",
    );
    res.status(200).json({
      success: true,
      message: "Business verification submitted",
      data: updated,
    });
  } catch (error) {
    console.error("Submit business verification error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to submit business verification",
    });
  }
});

router.patch("/businesses/:businessId/verification/review", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { status, note } = req.body;
    if (!["VERIFIED", "REJECTED", "MORE_INFO_REQUIRED"].includes(status)) {
      res.status(400).json({
        success: false,
        message: "Invalid verification status",
      });
      return;
    }
    const business = await db.orm.public.Business
      .where({ id: req.params.businessId })
      .first();
    if (!business) {
      res.status(404).json({ success: false, message: "Business not found" });
      return;
    }
    const updated = await db.orm.public.Business
      .where({ id: business.id })
      .update({
        verificationStatus: status,
        verificationReviewedAt: new Date(),
        verificationNote: typeof note === "string" ? note.trim() : null,
        status: status === "VERIFIED" ? "VERIFIED" : business.status,
      });
    const authReq = req as AuthRequest;
    for (const ownerId of await getBusinessOwnerIds(business.id)) {
      await notifyUser(
        ownerId,
        "BUSINESS_VERIFICATION",
        `Verification ${status === "VERIFIED" ? "approved" : status === "REJECTED" ? "rejected" : "update"}`,
        typeof note === "string" && note.trim()
          ? `Your business verification was reviewed: ${status}. Note: ${note.trim()}`
          : `Your business verification was reviewed: ${status}.`,
      );
    }
    await logBusinessActivity(
      authReq.user!.userId,
      "BUSINESS_VERIFICATION_REVIEWED",
      business.id,
      `Business verification reviewed with outcome ${status}`,
    );
    res.json({
      success: true,
      message: "Business verification reviewed",
      data: updated,
    });
  } catch (error) {
    console.error("Review business verification error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to review business verification",
    });
  }
});

router.post("/businesses/:businessId/invitations", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership || !["OWNER", "APPROVER"].includes(membership.role)) {
      res.status(403).json({
        success: false,
        message: "Only owners or approvers can invite employees",
      });
      return;
    }
    const { email, role } = req.body;
    if (
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim().toLowerCase()) ||
      !["EMPLOYEE", "APPROVER", "BUYER"].includes(role)
    ) {
      res.status(400).json({
        success: false,
        message: "A valid email and employee role are required",
      });
      return;
    }
    const token = randomBytes(48).toString("hex");
    const invitation = await db.orm.public.BusinessInvitation.create({
      businessId: req.params.businessId,
      email: email.trim().toLowerCase(),
      role,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    const invitee = await db.orm.public.User
      .where({ email: email.trim().toLowerCase() })
      .first();
    if (invitee) {
      await notifyUser(
        invitee.id,
        "BUSINESS_INVITATION",
        "New business invitation",
        `You have been invited to join a business as ${role}.`,
      );
    }
    await logBusinessActivity(
      authReq.user!.userId,
      "BUSINESS_INVITATION_CREATED",
      req.params.businessId,
      `Invitation created for ${email.trim().toLowerCase()} with role ${role}`,
    );
    res.status(201).json({
      success: true,
      message: "Business invitation created",
      data:
        ["development", "test"].includes(process.env.NODE_ENV ?? "")
          ? { invitationId: invitation.id, invitationToken: token }
          : { invitationId: invitation.id },
    });
  } catch (error) {
    console.error("Create business invitation error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create business invitation",
    });
  }
});

router.post("/invitations/:token/accept", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const tokenHash = createHash("sha256")
      .update(req.params.token)
      .digest("hex");
    const invitation = await db.orm.public.BusinessInvitation
      .where({ tokenHash })
      .first();
    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.revokedAt ||
      invitation.expiresAt.getTime() <= Date.now()
    ) {
      res.status(400).json({
        success: false,
        message: "Invitation is invalid, expired or already used",
      });
      return;
    }
    const user = await db.orm.public.User
      .where({ id: authReq.user!.userId })
      .first();
    if (!user || user.email.toLowerCase() !== invitation.email) {
      res.status(403).json({
        success: false,
        message: "This invitation is for a different email address",
      });
      return;
    }
    const existing = await db.orm.public.BusinessMember
      .where({ businessId: invitation.businessId, userId: user.id })
      .first();
    if (!existing) {
      await db.orm.public.BusinessMember.create({
        businessId: invitation.businessId,
        userId: user.id,
        role: invitation.role,
        status: "ACTIVE",
      });
    } else if (existing.status !== "ACTIVE") {
      await db.orm.public.BusinessMember
        .where({ id: existing.id })
        .update({ status: "ACTIVE", role: invitation.role });
    }
    await db.orm.public.BusinessInvitation
      .where({ id: invitation.id })
      .update({ acceptedAt: new Date() });
    for (const ownerId of await getBusinessOwnerIds(invitation.businessId)) {
      await notifyUser(
        ownerId,
        "BUSINESS_INVITATION",
        "Invitation accepted",
        `${user.email} accepted an invitation to join your business as ${invitation.role}.`,
      );
    }
    await logBusinessActivity(
      authReq.user!.userId,
      "BUSINESS_INVITATION_ACCEPTED",
      invitation.businessId,
      `Invitation accepted by ${user.email} with role ${invitation.role}`,
    );
    res.json({
      success: true,
      message: "Business invitation accepted",
    });
  } catch (error) {
    console.error("Accept business invitation error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to accept business invitation",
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

router.patch("/businesses/:businessId/members/:memberId/status", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const owner = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!owner || owner.role !== "OWNER") {
      res.status(403).json({
        success: false,
        message: "Only the business owner can change memberships",
      });
      return;
    }
    const { status, role } = req.body;
    if (!["ACTIVE", "SUSPENDED", "REMOVED"].includes(status)) {
      res.status(400).json({
        success: false,
        message: "Invalid membership status",
      });
      return;
    }
    const member = await db.orm.public.BusinessMember
      .where({ id: req.params.memberId, businessId: req.params.businessId })
      .first();
    if (!member) {
      res.status(404).json({
        success: false,
        message: "Business member not found",
      });
      return;
    }
    if (member.role === "OWNER" && status !== "ACTIVE") {
      res.status(400).json({
        success: false,
        message: "The business owner cannot be suspended or removed",
      });
      return;
    }
    const updated = await db.orm.public.BusinessMember
      .where({ id: member.id })
      .update({
        status,
        ...(typeof role === "string" &&
          ["EMPLOYEE", "APPROVER", "BUYER"].includes(role) && { role }),
      });
    await notifyUser(
      member.userId,
      "BUSINESS_MEMBERSHIP",
      "Membership updated",
      `Your membership status was changed to ${status}.`,
    );
    await logBusinessActivity(
      authReq.user!.userId,
      "BUSINESS_MEMBER_UPDATED",
      req.params.businessId,
      `Membership for member ${member.id} updated to status ${status}`,
    );
    res.json({
      success: true,
      message: "Business membership updated",
      data: updated,
    });
  } catch (error) {
    console.error("Update business membership error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update business membership",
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

router.get("/businesses/:businessId", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership && authReq.user!.role !== "ADMIN") {
      res.status(403).json({
        success: false,
        message: "You cannot access this business",
      });
      return;
    }
    const business = await db.orm.public.Business
      .where({ id: req.params.businessId })
      .first();
    if (!business) {
      res.status(404).json({ success: false, message: "Business not found" });
      return;
    }
    res.json({
      success: true,
      message: "Business profile fetched",
      data: { ...business, membershipRole: membership?.role ?? null },
    });
  } catch (error) {
    console.error("Fetch business profile error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch business profile",
    });
  }
});

router.patch("/businesses/:businessId", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership || membership.role !== "OWNER") {
      res.status(403).json({
        success: false,
        message: "Only the business owner can update the business profile",
      });
      return;
    }
    const business = await db.orm.public.Business
      .where({ id: req.params.businessId })
      .first();
    if (!business) {
      res.status(404).json({ success: false, message: "Business not found" });
      return;
    }

    const updates: Record<string, string | null> = {};
    const textFields: Array<[string, number]> = [
      ["tradingName", 160],
      ["industry", 120],
      ["companySize", 60],
      ["businessType", 60],
      ["phone", 40],
      ["website", 255],
      ["registeredAddress", 500],
      ["operationalAddress", 500],
    ];
    for (const [field, maxLength] of textFields) {
      const value = (req.body as Record<string, unknown>)[field];
      if (value === undefined) {
        continue;
      }
      if (value === null) {
        updates[field] = null;
        continue;
      }
      if (typeof value !== "string") {
        res.status(400).json({
          success: false,
          message: `${field} must be a string`,
        });
        return;
      }
      const trimmed = value.trim();
      if (trimmed.length > maxLength) {
        res.status(400).json({
          success: false,
          message: `${field} must be at most ${maxLength} characters`,
        });
        return;
      }
      updates[field] = trimmed || null;
    }
    if (Object.keys(updates).length === 0) {
      res.status(400).json({
        success: false,
        message: "No supported profile fields were provided",
      });
      return;
    }

    const updated = await db.orm.public.Business
      .where({ id: business.id })
      .update(updates);
    await logBusinessActivity(
      authReq.user!.userId,
      "BUSINESS_PROFILE_UPDATED",
      business.id,
      `Business profile updated with fields ${Object.keys(updates).join(", ")}`,
    );
    res.json({
      success: true,
      message: "Business profile updated",
      data: updated,
    });
  } catch (error) {
    console.error("Update business profile error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update business profile",
    });
  }
});

router.get("/businesses/:businessId/members", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership && authReq.user!.role !== "ADMIN") {
      res.status(403).json({
        success: false,
        message: "You cannot access this business",
      });
      return;
    }
    const members = await db.orm.public.BusinessMember
      .where({ businessId: req.params.businessId })
      .all();
    const membersWithUsers = [];
    for (const member of members) {
      const user = await db.orm.public.User
        .where({ id: member.userId })
        .first();
      membersWithUsers.push({
        id: member.id,
        userId: member.userId,
        role: member.role,
        status: member.status,
        createdAt: member.createdAt,
        email: user?.email ?? null,
        firstName: user?.firstName ?? null,
        lastName: user?.lastName ?? null,
      });
    }
    res.json({
      success: true,
      message: "Business members fetched",
      data: membersWithUsers,
    });
  } catch (error) {
    console.error("Fetch business members error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch business members",
    });
  }
});

router.get("/businesses/:businessId/invitations", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership || !["OWNER", "APPROVER"].includes(membership.role)) {
      res.status(403).json({
        success: false,
        message: "Only owners or approvers can view invitations",
      });
      return;
    }
    const invitations = await db.orm.public.BusinessInvitation
      .where({ businessId: req.params.businessId })
      .all();
    res.json({
      success: true,
      message: "Business invitations fetched",
      data: invitations.map(({ tokenHash: _tokenHash, ...invitation }) => invitation),
    });
  } catch (error) {
    console.error("Fetch business invitations error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch business invitations",
    });
  }
});

router.post("/businesses/:businessId/invitations/:id/resend", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership || !["OWNER", "APPROVER"].includes(membership.role)) {
      res.status(403).json({
        success: false,
        message: "Only owners or approvers can resend invitations",
      });
      return;
    }
    const invitation = await db.orm.public.BusinessInvitation
      .where({ id: req.params.id, businessId: req.params.businessId })
      .first();
    if (!invitation) {
      res.status(404).json({ success: false, message: "Invitation not found" });
      return;
    }
    if (invitation.acceptedAt) {
      res.status(409).json({
        success: false,
        message: "Accepted invitations cannot be resent",
      });
      return;
    }
    await db.orm.public.BusinessInvitation
      .where({ id: invitation.id })
      .update({ revokedAt: new Date() });

    const token = randomBytes(48).toString("hex");
    const replacement = await db.orm.public.BusinessInvitation.create({
      businessId: invitation.businessId,
      email: invitation.email,
      role: invitation.role,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    const invitee = await db.orm.public.User
      .where({ email: invitation.email })
      .first();
    if (invitee) {
      await notifyUser(
        invitee.id,
        "BUSINESS_INVITATION",
        "New business invitation",
        `You have a new invitation to join a business as ${invitation.role}.`,
      );
    }
    await logBusinessActivity(
      authReq.user!.userId,
      "BUSINESS_INVITATION_RESENT",
      invitation.businessId,
      `Invitation ${invitation.id} superseded with a new token for ${invitation.email}`,
    );
    res.status(201).json({
      success: true,
      message: "Business invitation resent",
      data:
        ["development", "test"].includes(process.env.NODE_ENV ?? "")
          ? { invitationId: replacement.id, invitationToken: token }
          : { invitationId: replacement.id },
    });
  } catch (error) {
    console.error("Resend business invitation error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to resend business invitation",
    });
  }
});

router.delete("/businesses/:businessId/invitations/:id", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership || !["OWNER", "APPROVER"].includes(membership.role)) {
      res.status(403).json({
        success: false,
        message: "Only owners or approvers can revoke invitations",
      });
      return;
    }
    const invitation = await db.orm.public.BusinessInvitation
      .where({ id: req.params.id, businessId: req.params.businessId })
      .first();
    if (!invitation) {
      res.status(404).json({ success: false, message: "Invitation not found" });
      return;
    }
    if (invitation.acceptedAt) {
      res.status(409).json({
        success: false,
        message: "Accepted invitations cannot be revoked",
      });
      return;
    }
    const updated = await db.orm.public.BusinessInvitation
      .where({ id: invitation.id })
      .update({ revokedAt: new Date() });
    await logBusinessActivity(
      authReq.user!.userId,
      "BUSINESS_INVITATION_REVOKED",
      invitation.businessId,
      `Invitation ${invitation.id} for ${invitation.email} revoked`,
    );
    res.json({
      success: true,
      message: "Business invitation revoked",
      data: updated,
    });
  } catch (error) {
    console.error("Revoke business invitation error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to revoke business invitation",
    });
  }
});

router.get("/businesses/:businessId/activity", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const membership = await getBusinessForUser(
      req.params.businessId,
      authReq.user!.userId,
    );
    if (!membership || !["OWNER", "APPROVER"].includes(membership.role)) {
      res.status(403).json({
        success: false,
        message: "Only owners or approvers can view business activity",
      });
      return;
    }
    const activity = await db.orm.public.AdminActivityLog
      .where({ resourceType: "BUSINESS", resourceId: req.params.businessId })
      .all();
    activity.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    res.json({
      success: true,
      message: "Business activity fetched",
      data: activity.slice(0, 100),
    });
  } catch (error) {
    console.error("Fetch business activity error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch business activity",
    });
  }
});

export default router;
