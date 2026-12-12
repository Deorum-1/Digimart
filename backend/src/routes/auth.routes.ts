import { Router } from "express";
import bcrypt from "bcryptjs";
import { db } from "../prisma/db.js";
import jwt from "jsonwebtoken";
import {
  authenticate,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { environment } from "../config/environment.js";
import { createInMemoryRateLimit } from "../middleware/rate-limit.middleware.js";

const router = Router();
const authRateLimit = createInMemoryRateLimit(15 * 60 * 1000, 20);

router.use(authRateLimit);

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { email, password, firstName, lastName, phone } = req.body;

    // Validate required fields
    if (!email || !password || !firstName || !lastName) {
      res.status(400).json({
        success: false,
        message: "Email, password, first name and last name are required",
      });
      return;
    }

    // Validate email
    const normalizedEmail = String(email).trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
      return;
    }

    // Validate password
    if (typeof password !== "string" || password.length < 8) {
      res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long",
      });
      return;
    }

    // Check if email already exists
    const existingUser = await db.orm.public.User.where({
      email: normalizedEmail,
    })
      .limit(1)
      .all();

    if (existingUser.length > 0) {
      res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
      return;
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create user
    const user = await db.orm.public.User.create({
      email: normalizedEmail,
      passwordHash,
      firstName: String(firstName).trim(),
      lastName: String(lastName).trim(),
      phone: phone ? String(phone).trim() : null,
    });

    // Return user details without password hash
    res.status(201).json({
      success: true,
      message: "Account created successfully",
      data: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);

    res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate required fields
    if (!email || !password) {
      res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    // Find user
    const users = await db.orm.public.User.where({ email: normalizedEmail })
      .limit(1)
      .all();

    const user = users[0];

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
      return;
    }

    // Check account status
    if (!user.isActive) {
      res.status(403).json({
        success: false,
        message: "Your account has been deactivated",
      });
      return;
    }

    // Verify password
    const passwordMatches = await bcrypt.compare(password, user.passwordHash);

    if (!passwordMatches) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
      return;
    }

    // Generate access token
    const token = jwt.sign(
      {
        userId: user.id,
        role: user.role,
      },
      environment.jwtSecret,
      {
        expiresIn: "1h",
        issuer: environment.jwtIssuer,
        audience: environment.jwtAudience,
      },
    );

    res.json({
      success: true,
      message: "Login successful",
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
        },
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
});

// GET /api/auth/me
router.get("/me", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const users = await db.orm.public.User.where({ id: userId }).limit(1).all();

    const user = users[0];

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found",
      });
      return;
    }

    res.json({
      success: true,
      message: "Account retrieved successfully",
      data: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    console.error("Account retrieval error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve account",
    });
  }
});

// PUT /api/auth/profile
router.put("/profile", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const { firstName, lastName, phone } = req.body;

    // Validate required fields
    if (
      firstName === undefined &&
      lastName === undefined &&
      phone === undefined
    ) {
      res.status(400).json({
        success: false,
        message: "Provide at least one field to update",
      });
      return;
    }

    // Validate name fields
    if (
      firstName !== undefined &&
      (typeof firstName !== "string" || !firstName.trim())
    ) {
      res.status(400).json({
        success: false,
        message: "First name must be a valid non-empty string",
      });
      return;
    }

    if (
      lastName !== undefined &&
      (typeof lastName !== "string" || !lastName.trim())
    ) {
      res.status(400).json({
        success: false,
        message: "Last name must be a valid non-empty string",
      });
      return;
    }

    if (phone !== undefined && phone !== null && typeof phone !== "string") {
      res.status(400).json({
        success: false,
        message: "Phone must be a string or null",
      });
      return;
    }

    const updateData: {
      firstName?: string;
      lastName?: string;
      phone?: string | null;
    } = {};

    if (firstName !== undefined) {
      updateData.firstName = firstName.trim();
    }

    if (lastName !== undefined) {
      updateData.lastName = lastName.trim();
    }

    if (phone !== undefined) {
      updateData.phone = phone === null ? null : phone.trim() || null;
    }

    const users = await db.orm.public.User.where({ id: userId }).limit(1).all();

    if (!users[0]) {
      res.status(404).json({
        success: false,
        message: "User not found",
      });
      return;
    }

    await db.orm.public.User.where({ id: userId }).update(updateData);

    const refreshedUsers = await db.orm.public.User.where({ id: userId })
      .limit(1)
      .all();

    const updatedUser = refreshedUsers[0];

    if (!updatedUser) {
      res.status(404).json({
        success: false,
        message: "User not found after update",
      });
      return;
    }

    res.json({
      success: true,
      message: "Profile updated successfully",
      data: {
        id: updatedUser.id,
        email: updatedUser.email,
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        phone: updatedUser.phone,
        role: updatedUser.role,
      },
    });
  } catch (error) {
    console.error("Profile update error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update profile",
    });
  }
});


 // PUT /api/auth/change-password
router.put("/change-password", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user!.userId;

    const { currentPassword, newPassword } = req.body;

    // Validate required fields
    if (!currentPassword || !newPassword) {
      res.status(400).json({
        success: false,
        message: "Current password and new password are required",
      });
      return;
    }

    // Validate new password
    if (typeof newPassword !== "string" || newPassword.length < 8) {
      res.status(400).json({
        success: false,
        message: "New password must be at least 8 characters long",
      });
      return;
    }

    if (currentPassword === newPassword) {
      res.status(400).json({
        success: false,
        message: "New password must be different from current password",
      });
      return;
    }

    // Find logged-in user
    const users = await db.orm.public.User
      .where({ id: userId })
      .limit(1)
      .all();

    const user = users[0];

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found",
      });
      return;
    }

    // Verify current password
    const passwordMatches = await bcrypt.compare(
      currentPassword,
      user.passwordHash
    );

    if (!passwordMatches) {
      res.status(401).json({
        success: false,
        message: "Current password is incorrect",
      });
      return;
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    // Update password in database
    await db.orm.public.User
      .where({ id: userId })
      .update({ passwordHash: newPasswordHash });

    res.json({
      success: true,
      message: "Password changed successfully. Please log in again.",
    });
  } catch (error) {
    console.error("Password change error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to change password",
    });
  }
});


export default router;
