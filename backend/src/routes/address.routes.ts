
import { Router } from "express";
import { db } from "../prisma/db.js";
import {
  authenticate,
  type AuthRequest,
} from "../middleware/auth.middleware.js";

const router = Router();


// POST /api/addresses
router.post("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const {
      fullName,
      phone,
      street,
      city,
      state,
      postalCode,
      country,
      isDefault,
    } = req.body;

    // Validate required fields
    if (!fullName || !phone || !street || !city || !state) {
      res.status(400).json({
        success: false,
        message: "Full name, phone, street, city and state are required",
      });
      return;
    }

    const address = await db.orm.public.Address.create({
      userId,
      fullName: String(fullName).trim(),
      phone: String(phone).trim(),
      street: String(street).trim(),
      city: String(city).trim(),
      state: String(state).trim(),
      postalCode: postalCode ? String(postalCode).trim() : null,
      country: country ? String(country).trim() : "Nigeria",
      isDefault: isDefault ?? false,
    });

    res.status(201).json({
      success: true,
      message: "Address added successfully",
      data: address,
    });
  } catch (error) {
    console.error("Address creation error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add address",
    });
  }
});

// GET /api/addresses
router.get("/", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const addresses = await db.orm.public.Address
      .where({ userId })
      .limit(20)
      .all();

    res.json({
      success: true,
      message: "Addresses fetched successfully",
      count: addresses.length,
      data: addresses,
    });
  } catch (error) {
    console.error("Address fetching error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch addresses",
    });
  }
});

// GET /api/addresses/:id
router.get("/:id", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const addressId = req.params.id;

    const addresses = await db.orm.public.Address
      .where({
        id: addressId,
        userId,
      })
      .limit(1)
      .all();

    if (addresses.length === 0) {
      res.status(404).json({
        success: false,
        message: "Address not found",
      });
      return;
    }

    res.json({
      success: true,
      message: "Address fetched successfully",
      data: addresses[0],
    });
  } catch (error) {
    console.error("Address fetching error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch address",
    });
  }
});

// PUT /api/addresses/:id
router.put("/:id", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const addressId = req.params.id;

    const {
      fullName,
      phone,
      street,
      city,
      state,
      postalCode,
      country,
      isDefault,
    } = req.body;

    const existingAddress = await db.orm.public.Address
      .where({ id: addressId, userId })
      .limit(1)
      .all();

    if (existingAddress.length === 0) {
      res.status(404).json({
        success: false,
        message: "Address not found",
      });
      return;
    }

    const updateData: Record<string, unknown> = {};

    if (fullName !== undefined) updateData.fullName = String(fullName).trim();
    if (phone !== undefined) updateData.phone = String(phone).trim();
    if (street !== undefined) updateData.street = String(street).trim();
    if (city !== undefined) updateData.city = String(city).trim();
    if (state !== undefined) updateData.state = String(state).trim();
    if (postalCode !== undefined) updateData.postalCode = postalCode ? String(postalCode).trim() : null;
    if (country !== undefined) updateData.country = String(country).trim();
    if (isDefault !== undefined) updateData.isDefault = isDefault;

    if (Object.keys(updateData).length === 0) {
      res.status(400).json({
        success: false,
        message: "No fields provided for update",
      });
      return;
    }

    await db.orm.public.Address
      .where({ id: addressId, userId })
      .update(updateData);

    const updatedAddress = await db.orm.public.Address
      .where({ id: addressId, userId })
      .limit(1)
      .all();

    res.json({
      success: true,
      message: "Address updated successfully",
      data: updatedAddress[0],
    });
  } catch (error) {
    console.error("Address update error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update address",
    });
  }
});

// DELETE /api/addresses/:id
router.delete("/:id", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;
    const addressId = req.params.id;

    const existingAddress = await db.orm.public.Address
      .where({ id: addressId, userId })
      .limit(1)
      .all();

    if (existingAddress.length === 0) {
      res.status(404).json({
        success: false,
        message: "Address not found",
      });
      return;
    }

    await db.orm.public.Address
      .where({ id: addressId, userId })
      .delete();

    res.json({
      success: true,
      message: "Address deleted successfully",
    });
  } catch (error) {
    console.error("Address deletion error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete address",
    });
  }
});

export default router;
