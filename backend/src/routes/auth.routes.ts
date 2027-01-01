import { Router } from "express";
import bcrypt from "bcryptjs";
import { db } from "../prisma/db.js";
import jwt from "jsonwebtoken";
import {
  authenticate,
  type AuthRequest,
} from "../middleware/auth.middleware.js";
import { environment } from "../config/environment.js";
import { createRateLimit } from "../middleware/rate-limit.middleware.js";
import { createHash, randomBytes } from "node:crypto";
import {
  clearAuthCookies,
  getCookieRefreshToken,
  isCookieAuthRequest,
  setAuthCookies,
} from "../utils/auth-cookies.js";
import { verifyGoogleIdentityToken } from "../services/google-identity.js";
import { resolveGoogleCustomer } from "../services/google-customer.js";

const router = Router();
const authRateLimit = createRateLimit(15 * 60 * 1000, 20);
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const createOpaqueToken = () => randomBytes(48).toString("hex");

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
    if (!user.isActive || user.isDeleted) {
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
    const refreshToken = createOpaqueToken();
    await db.orm.public.RefreshSession.create({
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const cookieAuth = isCookieAuthRequest(req);
    if (cookieAuth) setAuthCookies(res, token, refreshToken);
    res.json({
      success: true,
      message: "Login successful",
      data: {
        ...(cookieAuth ? {} : { token, refreshToken }),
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

// POST /api/auth/google
router.post("/google", async (req, res) => {
  if (!environment.googleClientId) {
    res.status(503).json({
      success: false,
      message: "Google sign-in is not configured",
    });
    return;
  }

  const idToken =
    typeof req.body?.credential === "string" ? req.body.credential.trim() : "";
  if (!idToken || idToken.length > 10_000) {
    res.status(400).json({
      success: false,
      message: "A valid Google credential is required",
    });
    return;
  }

  let identity;
  try {
    identity = await verifyGoogleIdentityToken(idToken, environment.googleClientId);
  } catch {
    res.status(401).json({
      success: false,
      message: "Google sign-in could not verify your account",
    });
    return;
  }

  try {
    const user = await resolveGoogleCustomer(identity, {
      findByEmail: async (email) => (
        await db.orm.public.User.where({ email }).limit(1).all()
      )[0],
      create: (account) => db.orm.public.User.create(account),
    });

    if (!user.isActive || user.isDeleted) {
      res.status(403).json({
        success: false,
        message: "Your account has been deactivated",
      });
      return;
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      environment.jwtSecret,
      {
        expiresIn: "1h",
        issuer: environment.jwtIssuer,
        audience: environment.jwtAudience,
      },
    );
    const refreshToken = createOpaqueToken();
    await db.orm.public.RefreshSession.create({
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const cookieAuth = isCookieAuthRequest(req);
    if (cookieAuth) setAuthCookies(res, token, refreshToken);
    res.json({
      success: true,
      message: "Google sign-in successful",
      data: {
        ...(cookieAuth ? {} : { token, refreshToken }),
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
    console.error("Google sign-in error:", error);
    res.status(500).json({
      success: false,
      message: "Google sign-in failed",
    });
  }
});

// POST /api/auth/refresh
router.post("/refresh", async (req, res) => {
  try {
    const refreshToken = isCookieAuthRequest(req)
      ? getCookieRefreshToken(req) ?? ""
      : typeof req.body?.refreshToken === "string"
        ? req.body.refreshToken.trim()
        : "";
    if (!refreshToken) {
      if (isCookieAuthRequest(req)) clearAuthCookies(res);
      res.status(400).json({
        success: false,
        code: "REFRESH_TOKEN_REQUIRED",
        message: "Refresh token is required",
      });
      return;
    }

    const session = await db.orm.public.RefreshSession
      .where({ tokenHash: hashToken(refreshToken) })
      .first();
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      if (isCookieAuthRequest(req)) clearAuthCookies(res);
      res.status(401).json({
        success: false,
        code: "INVALID_REFRESH_TOKEN",
        message: "Refresh token is invalid or expired",
      });
      return;
    }

    const user = await db.orm.public.User
      .where({ id: session.userId })
      .first();
    if (!user || !user.isActive || user.isDeleted) {
      if (isCookieAuthRequest(req)) clearAuthCookies(res);
      res.status(403).json({
        success: false,
        code: "ACCOUNT_UNAVAILABLE",
        message: "Account is unavailable",
      });
      return;
    }

    const newRefreshToken = createOpaqueToken();
    await db.orm.public.RefreshSession
      .where({ id: session.id })
      .update({ revokedAt: new Date() });
    await db.orm.public.RefreshSession.create({
      userId: user.id,
      tokenHash: hashToken(newRefreshToken),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const accessToken = jwt.sign(
      { userId: user.id, role: user.role },
      environment.jwtSecret,
      {
        expiresIn: "1h",
        issuer: environment.jwtIssuer,
        audience: environment.jwtAudience,
      },
    );

    const cookieAuth = isCookieAuthRequest(req);
    if (cookieAuth) setAuthCookies(res, accessToken, newRefreshToken);
    res.json({
      success: true,
      message: "Session refreshed successfully",
      data: cookieAuth
        ? {}
        : { token: accessToken, refreshToken: newRefreshToken },
    });
  } catch (error) {
    console.error("Refresh token error:", error);
    res.status(500).json({
      success: false,
      code: "REFRESH_FAILED",
      message: "Failed to refresh session",
    });
  }
});

// POST /api/auth/logout
router.post("/logout", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const refreshToken = isCookieAuthRequest(req)
      ? getCookieRefreshToken(req) ?? ""
      : typeof req.body?.refreshToken === "string"
        ? req.body.refreshToken.trim()
        : "";

    if (refreshToken) {
      await db.orm.public.RefreshSession
        .where({ tokenHash: hashToken(refreshToken), userId: authReq.user!.userId })
        .update({ revokedAt: new Date() });
    } else {
      const sessions = await db.orm.public.RefreshSession
        .where({ userId: authReq.user!.userId })
        .all();
      for (const session of sessions) {
        if (!session.revokedAt) {
          await db.orm.public.RefreshSession
            .where({ id: session.id })
            .update({ revokedAt: new Date() });
        }
      }
    }

    clearAuthCookies(res);
    res.json({
      success: true,
      message: "Logout successful",
    });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({
      success: false,
      code: "LOGOUT_FAILED",
      message: "Failed to log out",
    });
  }
});

// POST /api/auth/email-verification/request
router.post("/email-verification/request", authenticate, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const user = await db.orm.public.User
      .where({ id: authReq.user!.userId })
      .first();
    if (!user) {
      res.status(404).json({ success: false, code: "USER_NOT_FOUND", message: "User not found" });
      return;
    }

    const token = createOpaqueToken();
    await db.orm.public.AccountToken.create({
      userId: user.id,
      type: "EMAIL_VERIFY",
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    res.status(201).json({
      success: true,
      message: "Email verification requested",
      data:
        environment.nodeEnv === "development"
          ? { verificationToken: token }
          : undefined,
    });
  } catch (error) {
    console.error("Email verification request error:", error);
    res.status(500).json({
      success: false,
      code: "VERIFICATION_REQUEST_FAILED",
      message: "Failed to request email verification",
    });
  }
});

// POST /api/auth/email-verification/verify
router.post("/email-verification/verify", async (req, res) => {
  try {
    const token =
      typeof req.body?.token === "string" ? req.body.token.trim() : "";
    if (!token) {
      res.status(400).json({
        success: false,
        code: "VERIFICATION_TOKEN_REQUIRED",
        message: "Verification token is required",
      });
      return;
    }

    const record = await db.orm.public.AccountToken
      .where({ tokenHash: hashToken(token), type: "EMAIL_VERIFY" })
      .first();
    if (
      !record ||
      record.usedAt ||
      record.expiresAt.getTime() <= Date.now()
    ) {
      res.status(400).json({
        success: false,
        code: "INVALID_VERIFICATION_TOKEN",
        message: "Verification token is invalid or expired",
      });
      return;
    }

    await db.orm.public.User
      .where({ id: record.userId })
      .update({ emailVerifiedAt: new Date() });
    await db.orm.public.AccountToken
      .where({ id: record.id })
      .update({ usedAt: new Date() });

    res.json({
      success: true,
      message: "Email verified successfully",
    });
  } catch (error) {
    console.error("Email verification error:", error);
    res.status(500).json({
      success: false,
      code: "EMAIL_VERIFICATION_FAILED",
      message: "Failed to verify email",
    });
  }
});

// POST /api/auth/forgot-password
router.post("/forgot-password", async (req, res) => {
  try {
    const normalizedEmail =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const user = normalizedEmail
      ? await db.orm.public.User.where({ email: normalizedEmail }).first()
      : null;

    let resetToken: string | undefined;
    if (user && user.isActive && !user.isDeleted) {
      resetToken = createOpaqueToken();
      await db.orm.public.AccountToken.create({
        userId: user.id,
        type: "PASSWORD_RESET",
        tokenHash: hashToken(resetToken),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
    }

    res.json({
      success: true,
      message:
        "If an active account exists for this email, password reset instructions have been sent",
      data:
        environment.nodeEnv === "development" && resetToken
          ? { resetToken }
          : undefined,
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({
      success: false,
      code: "FORGOT_PASSWORD_FAILED",
      message: "Failed to process password reset request",
    });
  }
});

// POST /api/auth/reset-password
router.post("/reset-password", async (req, res) => {
  try {
    const token =
      typeof req.body?.token === "string" ? req.body.token.trim() : "";
    const newPassword =
      typeof req.body?.newPassword === "string"
        ? req.body.newPassword
        : "";
    if (!token || typeof newPassword !== "string" || newPassword.length < 8) {
      res.status(400).json({
        success: false,
        code: "INVALID_RESET_REQUEST",
        message: "A valid reset token and 8-character password are required",
      });
      return;
    }

    const record = await db.orm.public.AccountToken
      .where({ tokenHash: hashToken(token), type: "PASSWORD_RESET" })
      .first();
    if (
      !record ||
      record.usedAt ||
      record.expiresAt.getTime() <= Date.now()
    ) {
      res.status(400).json({
        success: false,
        code: "INVALID_RESET_TOKEN",
        message: "Reset token is invalid or expired",
      });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.orm.public.User
      .where({ id: record.userId })
      .update({ passwordHash });
    await db.orm.public.AccountToken
      .where({ id: record.id })
      .update({ usedAt: new Date() });

    const sessions = await db.orm.public.RefreshSession
      .where({ userId: record.userId })
      .all();
    for (const session of sessions) {
      if (!session.revokedAt) {
        await db.orm.public.RefreshSession
          .where({ id: session.id })
          .update({ revokedAt: new Date() });
      }
    }

    res.json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    console.error("Password reset error:", error);
    res.status(500).json({
      success: false,
      code: "PASSWORD_RESET_FAILED",
      message: "Failed to reset password",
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
      phoneVerifiedAt?: Date | null;
    } = {};

    if (firstName !== undefined) {
      updateData.firstName = firstName.trim();
    }

    if (lastName !== undefined) {
      updateData.lastName = lastName.trim();
    }

    if (phone !== undefined) {
      updateData.phone = phone === null ? null : phone.trim() || null;
      updateData.phoneVerifiedAt = null;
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

 // POST /api/auth/contact-change/request
 router.post("/contact-change/request", authenticate, async (req, res) => {
   try {
     const authReq = req as AuthRequest;
     const { type, value } = req.body;
     if (type !== "EMAIL_CHANGE" && type !== "PHONE_CHANGE") {
       res.status(400).json({
         success: false,
         code: "INVALID_CONTACT_CHANGE_TYPE",
         message: "Type must be EMAIL_CHANGE or PHONE_CHANGE",
       });
       return;
     }
     if (typeof value !== "string" || !value.trim()) {
       res.status(400).json({
         success: false,
         code: "CONTACT_VALUE_REQUIRED",
         message: "The new contact value is required",
       });
       return;
     }

     const targetValue =
       type === "EMAIL_CHANGE"
         ? value.trim().toLowerCase()
         : value.trim();
     if (
       type === "EMAIL_CHANGE" &&
       !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetValue)
     ) {
       res.status(400).json({
         success: false,
         code: "INVALID_EMAIL",
         message: "A valid email address is required",
       });
       return;
     }

     const token = createOpaqueToken();
     await db.orm.public.AccountToken.create({
       userId: authReq.user!.userId,
       type,
       targetValue,
       tokenHash: hashToken(token),
       expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
     });

     res.status(201).json({
       success: true,
       message: "Contact change verification requested",
       data:
         ["development", "test"].includes(environment.nodeEnv)
           ? { verificationToken: token }
           : undefined,
     });
   } catch (error) {
     console.error("Contact change request error:", error);
     res.status(500).json({
       success: false,
       code: "CONTACT_CHANGE_REQUEST_FAILED",
       message: "Failed to request contact change",
     });
   }
 });

 // POST /api/auth/contact-change/verify
 router.post("/contact-change/verify", async (req, res) => {
   try {
     const token =
       typeof req.body?.token === "string" ? req.body.token.trim() : "";
     if (!token) {
       res.status(400).json({
         success: false,
         code: "VERIFICATION_TOKEN_REQUIRED",
         message: "Verification token is required",
       });
       return;
     }
     const record = await db.orm.public.AccountToken
       .where({ tokenHash: hashToken(token) })
       .first();
     if (
       !record ||
       record.usedAt ||
       record.expiresAt.getTime() <= Date.now() ||
       !["EMAIL_CHANGE", "PHONE_CHANGE"].includes(record.type) ||
       !record.targetValue
     ) {
       res.status(400).json({
         success: false,
         code: "INVALID_CONTACT_TOKEN",
         message: "Contact change token is invalid or expired",
       });
       return;
     }

     if (record.type === "EMAIL_CHANGE") {
       const existing = await db.orm.public.User
         .where({ email: record.targetValue })
         .first();
       if (existing && existing.id !== record.userId) {
         res.status(409).json({
           success: false,
           code: "EMAIL_ALREADY_IN_USE",
           message: "The requested email is already in use",
         });
         return;
       }
       await db.orm.public.User
         .where({ id: record.userId })
         .update({
           email: record.targetValue,
           emailVerifiedAt: new Date(),
         });
     } else {
       await db.orm.public.User
         .where({ id: record.userId })
         .update({
           phone: record.targetValue,
           phoneVerifiedAt: new Date(),
         });
     }
     await db.orm.public.AccountToken
       .where({ id: record.id })
       .update({ usedAt: new Date() });

     res.json({
       success: true,
       message: "Contact change verified successfully",
     });
   } catch (error) {
     console.error("Contact change verification error:", error);
     res.status(500).json({
       success: false,
       code: "CONTACT_CHANGE_FAILED",
       message: "Failed to verify contact change",
     });
   }
 });

 // GET /api/auth/notification-preferences
 router.get("/notification-preferences", authenticate, async (req, res) => {
   try {
     const authReq = req as AuthRequest;
     let preferences = await db.orm.public.NotificationPreferences
       .where({ userId: authReq.user!.userId })
       .first();
     if (!preferences) {
       preferences = await db.orm.public.NotificationPreferences.create({
         userId: authReq.user!.userId,
         emailEnabled: true,
         smsEnabled: false,
         orderUpdates: true,
         marketing: false,
         securityAlerts: true,
       });
     }
     res.json({
       success: true,
       message: "Notification preferences fetched",
       data: preferences,
     });
   } catch (error) {
     console.error("Fetch notification preferences error:", error);
     res.status(500).json({
       success: false,
       code: "NOTIFICATION_PREFERENCES_FETCH_FAILED",
       message: "Failed to fetch notification preferences",
     });
   }
 });

 // PUT /api/auth/notification-preferences
 router.put("/notification-preferences", authenticate, async (req, res) => {
   try {
     const authReq = req as AuthRequest;
     const allowed = [
       "emailEnabled",
       "smsEnabled",
       "orderUpdates",
       "marketing",
       "securityAlerts",
     ] as const;
     const updateData: Record<string, boolean> = {};
     for (const field of allowed) {
       if (req.body[field] !== undefined) {
         if (typeof req.body[field] !== "boolean") {
           res.status(400).json({
             success: false,
             code: "INVALID_NOTIFICATION_PREFERENCE",
             message: `${field} must be a boolean`,
           });
           return;
         }
         updateData[field] = req.body[field];
       }
     }
     if (Object.keys(updateData).length === 0) {
       res.status(400).json({
         success: false,
         code: "NOTIFICATION_PREFERENCE_REQUIRED",
         message: "Provide at least one notification preference",
       });
       return;
     }

     let preferences = await db.orm.public.NotificationPreferences
       .where({ userId: authReq.user!.userId })
       .first();
     preferences = preferences
       ? await db.orm.public.NotificationPreferences
           .where({ id: preferences.id })
           .update(updateData)
       : await db.orm.public.NotificationPreferences.create({
           userId: authReq.user!.userId,
           emailEnabled: updateData.emailEnabled ?? true,
           smsEnabled: updateData.smsEnabled ?? false,
           orderUpdates: updateData.orderUpdates ?? true,
           marketing: updateData.marketing ?? false,
           securityAlerts: updateData.securityAlerts ?? true,
         });
     res.json({
       success: true,
       message: "Notification preferences updated",
       data: preferences,
     });
   } catch (error) {
     console.error("Update notification preferences error:", error);
     res.status(500).json({
       success: false,
       code: "NOTIFICATION_PREFERENCES_UPDATE_FAILED",
       message: "Failed to update notification preferences",
     });
   }
 });

 // POST /api/auth/deletion-request
 router.post("/deletion-request", authenticate, async (req, res) => {
   try {
     const authReq = req as AuthRequest;
     const existing = await db.orm.public.AccountDeletionRequest
       .where({ userId: authReq.user!.userId, status: "PENDING" })
       .first();
     if (existing) {
       res.status(409).json({
         success: false,
         code: "DELETION_REQUEST_EXISTS",
         message: "A deletion request is already pending",
       });
       return;
     }
     const reason =
       typeof req.body.reason === "string"
         ? req.body.reason.trim()
         : null;
     const request = await db.orm.public.AccountDeletionRequest.create({
       userId: authReq.user!.userId,
       reason,
       status: "PENDING",
       requestedAt: new Date(),
     });
     await db.orm.public.User
       .where({ id: authReq.user!.userId })
       .update({ isActive: false });
     res.status(201).json({
       success: true,
       message: "Account deletion request submitted",
       data: request,
     });
   } catch (error) {
     console.error("Account deletion request error:", error);
     res.status(500).json({
       success: false,
       code: "DELETION_REQUEST_FAILED",
       message: "Failed to submit deletion request",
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

    const sessions = await db.orm.public.RefreshSession
      .where({ userId })
      .all();
    for (const session of sessions) {
      if (!session.revokedAt) {
        await db.orm.public.RefreshSession
          .where({ id: session.id })
          .update({ revokedAt: new Date() });
      }
    }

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
