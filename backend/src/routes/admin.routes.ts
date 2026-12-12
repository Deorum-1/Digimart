import { logAdminActivity } from "../utils/admin-activity-log.js";
import { db } from "../prisma/db.js";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { Pool } from "pg";
import {
  authenticate,
  authorize,
} from "../middleware/auth.middleware.js";

const router = Router();

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"],
});

// GET /api/admin/dashboard
router.get(
  "/dashboard",
  authenticate,
  authorize("ADMIN"),
  async (_req, res) => {
    try {
      const [
        ordersResult,
        customersResult,
        productsResult,
        revenueResult,
        statusResult,
      ] = await Promise.all([
        pool.query(`
          SELECT COUNT(*)::int AS "totalOrders"
          FROM "Order"
        `),

        pool.query(`
          SELECT COUNT(*)::int AS "totalCustomers"
          FROM "User"
          WHERE role = 'CUSTOMER'
        `),

        pool.query(`
          SELECT
            COUNT(*)::int AS "totalProducts",
            COUNT(*) FILTER (WHERE "isActive" = true)::int AS "activeProducts"
          FROM "Product"
        `),

        pool.query(`
          SELECT
            COALESCE(
              SUM(p.amount - COALESCE(r."refundedAmount", 0)),
              0
            )::numeric AS "totalRevenue"
          FROM "Payment" p
          LEFT JOIN (
            SELECT "paymentId", SUM(amount) AS "refundedAmount"
            FROM "Refund"
            WHERE status = 'PROCESSED'
            GROUP BY "paymentId"
          ) r ON r."paymentId" = p.id
          WHERE p.status IN ('SUCCESS', 'REFUNDED')
        `),

        pool.query(`
          SELECT status, COUNT(*)::int AS count
          FROM "Order"
          GROUP BY status
          ORDER BY status
        `),
      ]);

      res.json({
        success: true,
        message: "Admin dashboard fetched successfully",
        data: {
          totalOrders: ordersResult.rows[0].totalOrders,
          totalCustomers: customersResult.rows[0].totalCustomers,
          totalProducts: productsResult.rows[0].totalProducts,
          activeProducts: productsResult.rows[0].activeProducts,
          totalRevenue: Number(revenueResult.rows[0].totalRevenue),
          currency: "NGN",
          ordersByStatus: statusResult.rows,
        },
      });
    } catch (error) {
      console.error("Admin dashboard error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch admin dashboard",
      });
    }
  }
);

// GET /api/admin/recent-orders
router.get(
  "/recent-orders",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const parsedLimit = Number(req.query.limit);
      const limit = Number.isInteger(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 50)
        : 10;

      const result = await pool.query(
        `
          SELECT
            o.id,
            o."orderNumber",
            o.status,
            o."totalAmount",
            o."createdAt",
            u."firstName",
            u."lastName",
            u.email,
            p.status AS "paymentStatus"
          FROM "Order" o
          JOIN "User" u ON u.id = o."userId"
          LEFT JOIN "Payment" p ON p."orderId" = o.id
          ORDER BY o."createdAt" DESC
          LIMIT $1
        `,
        [limit]
      );

      res.json({
        success: true,
        message: "Recent orders fetched successfully",
        data: result.rows.map((order) => ({
          ...order,
          totalAmount: Number(order.totalAmount),
        })),
      });
    } catch (error) {
      console.error("Recent orders error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch recent orders",
      });
    }
  }
);

// GET /api/admin/top-products
router.get(
  "/top-products",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const parsedLimit = Number(req.query.limit);
      const limit = Number.isInteger(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 50)
        : 10;

      const result = await pool.query(
        `
          SELECT
            oi."productId",
            oi."productName",
            SUM(oi.quantity)::int AS "unitsSold",
            SUM(
              oi.subtotal *
              CASE
                WHEN p.amount > 0 THEN
                  GREATEST(p.amount - COALESCE(r."refundedAmount", 0), 0) /
                  p.amount
                ELSE 0
              END
            )::numeric AS "totalSales"
          FROM "OrderItem" oi
          JOIN "Order" o ON o.id = oi."orderId"
          JOIN "Payment" p ON p."orderId" = o.id
          LEFT JOIN (
            SELECT "paymentId", SUM(amount) AS "refundedAmount"
            FROM "Refund"
            WHERE status = 'PROCESSED'
            GROUP BY "paymentId"
          ) r ON r."paymentId" = p.id
          WHERE p.status = 'SUCCESS'
          GROUP BY oi."productId", oi."productName"
          ORDER BY "unitsSold" DESC, "totalSales" DESC
          LIMIT $1
        `,
        [limit]
      );

      res.json({
        success: true,
        message: "Top-selling products fetched successfully",
        data: result.rows.map((product) => ({
          ...product,
          totalSales: Number(product.totalSales),
        })),
      });
    } catch (error) {
      console.error("Top products error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch top-selling products",
      });
    }
  }
);


// GET /api/admin/customers
router.get(
  "/customers",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const search = String(req.query.search ?? "").trim();
      const parsedLimit = Number(req.query.limit);
      const limit =
        Number.isInteger(parsedLimit) && parsedLimit > 0
          ? Math.min(parsedLimit, 100)
          : 20;

      const parsedPage = Number(req.query.page);
      const page =
        Number.isInteger(parsedPage) && parsedPage > 0
          ? parsedPage
          : 1;

      const offset = (page - 1) * limit;

      const searchPattern = `%${search}%`;

      const [customersResult, countResult] = await Promise.all([
        pool.query(
          `
            SELECT
              u.id,
              u."firstName",
              u."lastName",
              u.email,
              u.phone,
              u."isActive",
              u."createdAt",
              COUNT(o.id)::int AS "totalOrders",
              COALESCE(
                SUM(
                  o."totalAmount" - COALESCE(r."refundedAmount", 0)
                ) FILTER (WHERE p.status IN ('SUCCESS', 'REFUNDED')),
                0
              )::numeric AS "totalSpent"
            FROM "User" u
            LEFT JOIN "Order" o ON o."userId" = u.id
            LEFT JOIN "Payment" p ON p."orderId" = o.id
            LEFT JOIN (
              SELECT "paymentId", SUM(amount) AS "refundedAmount"
              FROM "Refund"
              WHERE status = 'PROCESSED'
              GROUP BY "paymentId"
            ) r ON r."paymentId" = p.id
            WHERE u.role = 'CUSTOMER'
              AND (
                $1 = ''
                OR u.email ILIKE $2
                OR u."firstName" ILIKE $2
                OR u."lastName" ILIKE $2
              )
            GROUP BY u.id
            ORDER BY u."createdAt" DESC
            LIMIT $3 OFFSET $4
          `,
          [search, searchPattern, limit, offset]
        ),

        pool.query(
          `
            SELECT COUNT(*)::int AS total
            FROM "User" u
            WHERE u.role = 'CUSTOMER'
              AND (
                $1 = ''
                OR u.email ILIKE $2
                OR u."firstName" ILIKE $2
                OR u."lastName" ILIKE $2
              )
          `,
          [search, searchPattern]
        ),
      ]);

      const total = countResult.rows[0].total;

      res.json({
        success: true,
        message: "Customers fetched successfully",
        data: customersResult.rows.map((customer) => ({
          ...customer,
          totalSpent: Number(customer.totalSpent),
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPreviousPage: page > 1,
        },
      });
    } catch (error) {
      console.error("Fetch customers error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch customers",
      });
    }
  }
);



// GET /api/admin/customers/:id
router.get(
  "/customers/:id",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const customerId = String(req.params.id);

      const customerResult = await pool.query(
        `
          SELECT
            id,
            "firstName",
            "lastName",
            email,
            phone,
            role,
            "isActive",
            "createdAt",
            "updatedAt"
          FROM "User"
          WHERE id = $1 AND role = 'CUSTOMER'
          LIMIT 1
        `,
        [customerId]
      );

      if (customerResult.rows.length === 0) {
        res.status(404).json({
          success: false,
          message: "Customer not found",
        });
        return;
      }

      const ordersResult = await pool.query(
        `
          SELECT
            o.id,
            o."orderNumber",
            o.status,
            o."totalAmount",
            o."createdAt",
            p.status AS "paymentStatus",
            p.reference AS "paymentReference"
          FROM "Order" o
          LEFT JOIN "Payment" p ON p."orderId" = o.id
          WHERE o."userId" = $1
          ORDER BY o."createdAt" DESC
        `,
        [customerId]
      );

      const summaryResult = await pool.query(
        `
          SELECT
            COUNT(o.id)::int AS "totalOrders",
            COUNT(o.id) FILTER (
              WHERE p.status IN ('SUCCESS', 'REFUNDED')
            )::int AS "paidOrders",
            COALESCE(
              SUM(
                o."totalAmount" - COALESCE(r."refundedAmount", 0)
              ) FILTER (
                WHERE p.status IN ('SUCCESS', 'REFUNDED')
              ),
              0
            )::numeric AS "totalSpent"
          FROM "Order" o
          LEFT JOIN "Payment" p ON p."orderId" = o.id
          LEFT JOIN (
            SELECT "paymentId", SUM(amount) AS "refundedAmount"
            FROM "Refund"
            WHERE status = 'PROCESSED'
            GROUP BY "paymentId"
          ) r ON r."paymentId" = p.id
          WHERE o."userId" = $1
        `,
        [customerId]
      );

      res.json({
        success: true,
        message: "Customer details fetched successfully",
        data: {
          customer: customerResult.rows[0],
          summary: {
            ...summaryResult.rows[0],
            totalSpent: Number(summaryResult.rows[0].totalSpent),
          },
          orders: ordersResult.rows.map((order) => ({
            ...order,
            totalAmount: Number(order.totalAmount),
          })),
        },
      });
    } catch (error) {
      console.error("Fetch customer details error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch customer details",
      });
    }
  }
);


// PATCH /api/admin/customers/:id/status
router.patch(
  "/customers/:id/status",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const customerId = String(req.params.id);
      const { isActive } = req.body;

      if (typeof isActive !== "boolean") {
        res.status(400).json({
          success: false,
          message: "isActive must be true or false",
        });
        return;
      }

      const result = await pool.query(
        `
          UPDATE "User"
          SET "isActive" = $1,
              "updatedAt" = NOW()
          WHERE id = $2
            AND role = 'CUSTOMER'
          RETURNING
            id,
            "firstName",
            "lastName",
            email,
            "isActive",
            "updatedAt"
        `,
        [isActive, customerId]
      );

      if (result.rows.length === 0) {
        res.status(404).json({
          success: false,
          message: "Customer not found",
        });
        return;
      }

      const adminId = (req as any).user?.userId;

      if (adminId) {
        await logAdminActivity({
          adminId,
          action: isActive ? "ACTIVATE" : "DEACTIVATE",
          resourceType: "CUSTOMER",
          resourceId: customerId,
          description: `${isActive ? "Activated" : "Deactivated"} customer account for ${result.rows[0].email}`,
          ipAddress: req.ip,
          userAgent: req.get("user-agent") ?? null,
        });
      }

      res.json({
        success: true,
        message: isActive
          ? "Customer account activated successfully"
          : "Customer account deactivated successfully",
        data: result.rows[0],
      });
    } catch (error) {
      console.error("Update customer status error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to update customer status",
      });
    }
  }
);


// GET /api/admin/admins
router.get(
  "/admins",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const search = String(req.query.search ?? "").trim();

      const parsedLimit = Number(req.query.limit);
      const limit =
        Number.isInteger(parsedLimit) && parsedLimit > 0
          ? Math.min(parsedLimit, 100)
          : 20;

      const parsedPage = Number(req.query.page);
      const page =
        Number.isInteger(parsedPage) && parsedPage > 0
          ? parsedPage
          : 1;

      const offset = (page - 1) * limit;
      const searchPattern = `%${search}%`;

      const [adminsResult, countResult] = await Promise.all([
        pool.query(
          `
            SELECT
              id,
              "firstName",
              "lastName",
              email,
              phone,
              role,
              "isActive",
              "createdAt",
              "updatedAt"
            FROM "User"
            WHERE role = 'ADMIN'
              AND (
                $1 = ''
                OR email ILIKE $2
                OR "firstName" ILIKE $2
                OR "lastName" ILIKE $2
              )
            ORDER BY "createdAt" DESC
            LIMIT $3 OFFSET $4
          `,
          [search, searchPattern, limit, offset]
        ),

        pool.query(
          `
            SELECT COUNT(*)::int AS total
            FROM "User"
            WHERE role = 'ADMIN'
              AND (
                $1 = ''
                OR email ILIKE $2
                OR "firstName" ILIKE $2
                OR "lastName" ILIKE $2
              )
          `,
          [search, searchPattern]
        ),
      ]);

      const total = countResult.rows[0].total;

      res.json({
        success: true,
        message: "Administrators fetched successfully",
        data: adminsResult.rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPreviousPage: page > 1,
        },
      });
    } catch (error) {
      console.error("Fetch administrators error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch administrators",
      });
    }
  }
);

// GET /api/admin/admins/:id
router.get(
  "/admins/:id",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const { id } = req.params;

      const result = await pool.query(
        `
          SELECT
            id,
            "firstName",
            "lastName",
            email,
            phone,
            role,
            "isActive",
            "createdAt",
            "updatedAt"
          FROM "User"
          WHERE id = $1
            AND role = 'ADMIN'
          LIMIT 1
        `,
        [id]
      );

      if (result.rows.length === 0) {
        res.status(404).json({
          success: false,
          message: "Administrator not found",
        });
        return;
      }

      res.json({
        success: true,
        message: "Administrator fetched successfully",
        data: result.rows[0],
      });
    } catch (error) {
      console.error("Fetch administrator error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch administrator",
      });
    }
  }
);

// POST /api/admin/admins
router.post(
  "/admins",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const {
        firstName,
        lastName,
        email,
        password,
        phone,
      } = req.body;

      // Validate required fields
      if (
        !firstName?.trim() ||
        !lastName?.trim() ||
        !email?.trim() ||
        !password
      ) {
        res.status(400).json({
          success: false,
          message: "First name, last name, email and password are required",
        });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid email address",
        });
        return;
      }

      if (typeof password !== "string" || password.length < 8) {
        res.status(400).json({
          success: false,
          message: "Password must be at least 8 characters long",
        });
        return;
      }

      // Check whether email already exists
      const existingUser = await pool.query(
        `SELECT id FROM "User" WHERE email = $1`,
        [normalizedEmail]
      );

      if (existingUser.rows.length > 0) {
        res.status(409).json({
          success: false,
          message: "An account with this email already exists",
        });
        return;
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, 12);

      // Create administrator
      const result = await pool.query(
        `
          INSERT INTO "User" (
            id,
            "firstName",
            "lastName",
            email,
            "passwordHash",
            phone,
            role,
            "isActive",
            "createdAt",
            "updatedAt"
          )
          VALUES (
            gen_random_uuid(),
            $1,
            $2,
            $3,
            $4,
            $5,
            'ADMIN',
            true,
            NOW(),
            NOW()
          )
          RETURNING
            id,
            "firstName",
            "lastName",
            email,
            phone,
            role,
            "isActive",
            "createdAt",
            "updatedAt"
        `,
        [
          firstName.trim(),
          lastName.trim(),
          normalizedEmail,
          passwordHash,
          phone?.trim() || null,
        ]
      );

           const adminId = (req as any).user?.userId;

      if (adminId) {
        await logAdminActivity({
          adminId,
          action: "CREATE",
          resourceType: "ADMIN",
          resourceId: result.rows[0].id,
          description: `Created administrator account for ${normalizedEmail}`,
          ipAddress: req.ip,
          userAgent: req.get("user-agent") ?? null,
        });
      }

      res.status(201).json({
        success: true,
        message: "Administrator created successfully",
        data: result.rows[0],
      });
    } catch (error) {
      console.error("Create administrator error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to create administrator",
      });
    }
  }
);


// PATCH /api/admin/admins/:id/status
router.patch(
  "/admins/:id/status",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    const client = await pool.connect();

    let transactionStarted = false;

    try {
      const { id } = req.params;
      const { isActive } = req.body;

      if (typeof isActive !== "boolean") {
        res.status(400).json({
          success: false,
          message: "isActive must be a boolean",
        });
        return;
      }

      await client.query("BEGIN");
      transactionStarted = true;

      // Lock administrator records
      const admins = await client.query(
        `
          SELECT id, "isActive"
          FROM "User"
          WHERE role = 'ADMIN'
          ORDER BY id
          FOR UPDATE
        `
      );

      const admin = admins.rows.find(
        (item) => item.id === id
      );

      if (!admin) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        res.status(404).json({
          success: false,
          message: "Administrator not found",
        });
        return;
      }

      // Check last active administrator first
      if (!isActive && admin.isActive) {
        const activeAdmins = admins.rows.filter(
          (item) => item.isActive
        );

        if (activeAdmins.length <= 1) {
          await client.query("ROLLBACK");
          transactionStarted = false;

          res.status(400).json({
            success: false,
            message: "Cannot deactivate the last active administrator",
          });
          return;
        }
      }

      // Prevent self-deactivation
      if (
        id === (req as any).user?.userId &&
        !isActive
      ) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        res.status(400).json({
          success: false,
          message: "You cannot deactivate your own account",
        });
        return;
      }

      // Update administrator status
      const result = await client.query(
        `
          UPDATE "User"
          SET
            "isActive" = $1,
            "updatedAt" = NOW()
          WHERE id = $2
            AND role = 'ADMIN'
          RETURNING
            id,
            "firstName",
            "lastName",
            email,
            role,
            "isActive",
            "updatedAt"
        `,
        [isActive, id]
      );

      await client.query("COMMIT");
      transactionStarted = false;
            const adminId = (req as any).user?.userId;

      if (adminId) {
        await logAdminActivity({
          adminId,
          action: isActive ? "ACTIVATE" : "DEACTIVATE",
          resourceType: "ADMIN",
          resourceId: id,
          description: `${isActive ? "Activated" : "Deactivated"} administrator account`,
          ipAddress: req.ip,
          userAgent: req.get("user-agent") ?? null,
        });
      }
      res.json({
        success: true,
        message: `Administrator ${
          isActive ? "activated" : "deactivated"
        } successfully`,
        data: result.rows[0],
      });
    } catch (error) {
      if (transactionStarted) {
        await client.query("ROLLBACK");
      }

      console.error("Update administrator status error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to update administrator status",
      });
    } finally {
      client.release();
    }
  }
);



// GET /api/admin/activity-logs
router.get(
  "/activity-logs",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const parsedPage = Number(req.query.page);
      const page =
        Number.isInteger(parsedPage) && parsedPage > 0
          ? parsedPage
          : 1;

      const parsedLimit = Number(req.query.limit);
      const limit =
        Number.isInteger(parsedLimit) && parsedLimit > 0
          ? Math.min(parsedLimit, 100)
          : 20;

      const offset = (page - 1) * limit;

      const adminId = String(req.query.adminId ?? "").trim();
      const action = String(req.query.action ?? "").trim();
      const resourceType = String(req.query.resourceType ?? "").trim();
      const search = String(req.query.search ?? "").trim();

      const conditions: string[] = [];
      const values: unknown[] = [];

      const addFilter = (condition: string, value: string) => {
        values.push(value);
        conditions.push(condition.replace("?", `$${values.length}`));
      };

      if (adminId) {
        addFilter('"adminId" = ?', adminId);
      }

      if (action) {
        addFilter("action = ?", action);
      }

      if (resourceType) {
        addFilter('"resourceType" = ?', resourceType);
      }

      if (search) {
        values.push(`%${search}%`);
        const searchParameter = `$${values.length}`;

        conditions.push(`
          (
            description ILIKE ${searchParameter}
            OR action ILIKE ${searchParameter}
            OR "resourceType" ILIKE ${searchParameter}
            OR "resourceId" ILIKE ${searchParameter}
          )
        `);
      }

      const whereClause =
        conditions.length > 0
          ? `WHERE ${conditions.join(" AND ")}`
          : "";

      const [logsResult, countResult] = await Promise.all([
        pool.query(
          `
            SELECT
              l.id,
              l."adminId",
              l.action,
              l."resourceType",
              l."resourceId",
              l.description,
              l."ipAddress",
              l."userAgent",
              l."createdAt",
              u."firstName" AS "adminFirstName",
              u."lastName" AS "adminLastName",
              u.email AS "adminEmail"
            FROM "AdminActivityLog" l
            LEFT JOIN "User" u ON u.id = l."adminId"
            ${whereClause}
            ORDER BY l."createdAt" DESC
            LIMIT $${values.length + 1}
            OFFSET $${values.length + 2}
          `,
          [...values, limit, offset]
        ),

        pool.query(
          `
            SELECT COUNT(*)::int AS total
            FROM "AdminActivityLog"
            ${whereClause}
          `,
          values
        ),
      ]);

      const total = countResult.rows[0].total;

      res.json({
        success: true,
        message: "Admin activity logs fetched successfully",
        data: logsResult.rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPreviousPage: page > 1,
        },
      });
    } catch (error) {
      console.error("Fetch admin activity logs error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch admin activity logs",
      });
    }
  }
);

// GET /api/admin/activity-logs/:id
router.get(
  "/activity-logs/:id",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const { id } = req.params;

      const result = await pool.query(
        `
          SELECT
            l.id,
            l."adminId",
            l.action,
            l."resourceType",
            l."resourceId",
            l.description,
            l."ipAddress",
            l."userAgent",
            l."createdAt",
            u."firstName" AS "adminFirstName",
            u."lastName" AS "adminLastName",
            u.email AS "adminEmail"
          FROM "AdminActivityLog" l
          LEFT JOIN "User" u ON u.id = l."adminId"
          WHERE l.id = $1
          LIMIT 1
        `,
        [id]
      );

      if (result.rows.length === 0) {
        res.status(404).json({
          success: false,
          message: "Activity log not found",
        });
        return;
      }

      res.json({
        success: true,
        message: "Activity log fetched successfully",
        data: result.rows[0],
      });
    } catch (error) {
      console.error("Fetch admin activity log error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch activity log",
      });
    }
  }
);

// GET /api/admin/businesses
router.get(
  "/businesses",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const search = String(req.query.search ?? "").trim();
      const status = String(req.query.status ?? "").trim();
      const verificationStatus = String(req.query.verificationStatus ?? "").trim();

      const parsedLimit = Number(req.query.limit);
      const limit = Number.isInteger(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 20;
      const parsedPage = Number(req.query.page);
      const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
      const offset = (page - 1) * limit;

      const conditions: string[] = [];
      const params: unknown[] = [];
      if (search) {
        params.push(`%${search}%`);
        const searchIndex = params.length;
        conditions.push(
          `("legalName" ILIKE $${searchIndex} OR "tradingName" ILIKE $${searchIndex} OR email ILIKE $${searchIndex} OR "registrationNumber" ILIKE $${searchIndex})`,
        );
      }
      if (status) {
        params.push(status);
        conditions.push(`status = $${params.length}`);
      }
      if (verificationStatus) {
        params.push(verificationStatus);
        conditions.push(`"verificationStatus" = $${params.length}`);
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

      const totalResult = await pool.query(
        `SELECT COUNT(*)::int AS total FROM "Business" ${whereClause}`,
        params,
      );
      params.push(limit, offset);
      const result = await pool.query(
        `
          SELECT
            id,
            "legalName",
            "tradingName",
            "registrationNumber",
            industry,
            "businessType",
            email,
            phone,
            status,
            "verificationStatus",
            "verificationSubmittedAt",
            "verificationReviewedAt",
            "createdAt",
            "updatedAt",
            (SELECT COUNT(*)::int FROM "BusinessMember" m WHERE m."businessId" = b.id) AS "memberCount"
          FROM "Business" b
          ${whereClause}
          ORDER BY "createdAt" DESC
          LIMIT $${params.length - 1} OFFSET $${params.length}
        `,
        params,
      );

      res.json({
        success: true,
        message: "Businesses fetched successfully",
        data: {
          businesses: result.rows,
          pagination: {
            page,
            limit,
            total: totalResult.rows[0].total,
            totalPages: Math.max(1, Math.ceil(totalResult.rows[0].total / limit)),
          },
        },
      });
    } catch (error) {
      console.error("List businesses error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch businesses",
      });
    }
  }
);

// GET /api/admin/businesses/:id
router.get(
  "/businesses/:id",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const businessId = String(req.params.id);

      const businessResult = await pool.query(
        `SELECT * FROM "Business" WHERE id = $1`,
        [businessId],
      );
      if (businessResult.rows.length === 0) {
        res.status(404).json({
          success: false,
          message: "Business not found",
        });
        return;
      }

      const membersResult = await pool.query(
        `
          SELECT
            m.id,
            m."userId",
            m.role,
            m.status,
            m."createdAt",
            u.email,
            u."firstName",
            u."lastName"
          FROM "BusinessMember" m
          JOIN "User" u ON u.id = m."userId"
          WHERE m."businessId" = $1
          ORDER BY m."createdAt" ASC
        `,
        [businessId],
      );

      res.json({
        success: true,
        message: "Business fetched successfully",
        data: {
          ...businessResult.rows[0],
          members: membersResult.rows,
        },
      });
    } catch (error) {
      console.error("Fetch business error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to fetch business",
      });
    }
  }
);

// PATCH /api/admin/businesses/:id/status
router.patch(
  "/businesses/:id/status",
  authenticate,
  authorize("ADMIN"),
  async (req, res) => {
    try {
      const businessId = String(req.params.id);
      const { status, reason } = req.body;

      const allowedStatuses = [
        "PENDING",
        "UNDER_REVIEW",
        "VERIFIED",
        "REJECTED",
        "SUSPENDED",
        "INACTIVE",
      ];
      if (typeof status !== "string" || !allowedStatuses.includes(status)) {
        res.status(400).json({
          success: false,
          message: "A valid business status is required",
        });
        return;
      }

      const currentResult = await pool.query(
        `SELECT id, "legalName", status FROM "Business" WHERE id = $1`,
        [businessId],
      );
      if (currentResult.rows.length === 0) {
        res.status(404).json({
          success: false,
          message: "Business not found",
        });
        return;
      }
      const business = currentResult.rows[0];
      if (business.status === status) {
        res.status(409).json({
          success: false,
          message: "Business is already in this status",
        });
        return;
      }

      const result = await pool.query(
        `
          UPDATE "Business"
          SET status = $1,
              "updatedAt" = NOW()
          WHERE id = $2
          RETURNING id, "legalName", status, "verificationStatus", "updatedAt"
        `,
        [status, businessId],
      );

      const adminId = (req as any).user?.userId;
      if (adminId) {
        await logAdminActivity({
          adminId,
          action: "BUSINESS_STATUS_CHANGE",
          resourceType: "BUSINESS",
          resourceId: businessId,
          description: `Changed business status from ${business.status} to ${status}${reason ? `: ${reason}` : ""}`,
          ipAddress: req.ip,
          userAgent: req.get("user-agent") ?? null,
        });

        const ownerMemberships = await db.orm.public.BusinessMember
          .where({ businessId, role: "OWNER", status: "ACTIVE" })
          .all();
        for (const owner of ownerMemberships) {
          await db.orm.public.Notification.create({
            userId: owner.userId,
            type: "BUSINESS_STATUS",
            title: "Business account status updated",
            body: `Your business account status changed from ${business.status} to ${status}.`,
          });
        }
      }

      res.json({
        success: true,
        message: "Business status updated successfully",
        data: result.rows[0],
      });
    } catch (error) {
      console.error("Update business status error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to update business status",
      });
    }
  }
);

export default router;
