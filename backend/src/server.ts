import addressRoutes from "./routes/address.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import manufacturerRoutes from "./routes/manufacturer.routes.js";
import brandRoutes from "./routes/brands.routes.js";
import supportRoutes from "./routes/support.routes.js";
import inventoryRoutes from "./routes/inventory.routes.js";
import pricingRoutes from "./routes/pricing.routes.js";
import procurementRoutes from "./routes/procurement.routes.js";
import fulfilmentRoutes from "./routes/fulfilment.routes.js";
import storefrontRoutes from "./routes/storefront.routes.js";
import operationsRoutes from "./routes/operations.routes.js";
import { securityHeaders } from "./middleware/security.middleware.js";
import productRoutes from './routes/product.routes.js';
import authRoutes from './routes/auth.routes.js';
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import completionRoutes from "./routes/completion.routes.js";
import { db } from './prisma/db.js';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from "compression";
import cookieParser from "cookie-parser";
import path from 'path';
import { environment } from "./config/environment.js";
import { startExchangeRateScheduler } from "./services/exchange-rate.service.js";
import { csrfProtection } from "./middleware/csrf.middleware.js";
import { requestContext } from "./middleware/request.middleware.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error.middleware.js";

const app = express();
const PORT = environment.port;
app.set("trust proxy", 1);

// Middleware
app.use(requestContext);
app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || environment.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Auth-Mode",
      "X-CSRF-Token",
    ],
  }),
);
app.use(compression({ threshold: 1024 }));
app.use(cookieParser());
app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json" })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(csrfProtection);
app.use('/api/products', productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/manufacturers", manufacturerRoutes);
app.use("/api/brands", brandRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/pricing", pricingRoutes);
app.use("/api/procurement", procurementRoutes);
app.use("/api/fulfilment", fulfilmentRoutes);
app.use("/api/storefront", storefrontRoutes);
app.use("/api/operations", operationsRoutes);
app.use('/api/auth', authRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/completion", completionRoutes);

// Local-dev uploads fallback (used by upload.routes.ts when BLOB_READ_WRITE_TOKEN
// is not set). In production images are served from Vercel Blob.
if (!process.env.BLOB_READ_WRITE_TOKEN && environment.nodeEnv !== "production") {
  app.use("/uploads", express.static(path.join(process.cwd(), "storage", "uploads")));
}

// Welcome route
app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'Welcome to DigiMart API',
  });
});

// Health check route
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'DigiMart API is running',
    data: { status: "ok" },
  });
});

app.get('/api/ready', async (_req, res) => {
  try {
    const query = db.raw.sql`
      SELECT 1 AS ready
    `
      .returnsRow({
        ready: 'pg/int4@1',
      })
      .build();
    await db.query(query);
    res.json({
      success: true,
      message: "DigiMart API is ready",
      data: { status: "ready" },
    });
  } catch (error) {
    console.error("Readiness check failed:", error);
    res.status(503).json({
      success: false,
      code: "NOT_READY",
      message: "Database is unavailable",
    });
  }
});

// Database connection test
app.get('/api/db-test', async (_req, res) => {
  try {
    const query = db.raw.sql`
      SELECT NOW() AS "currentTime"
    `
      .returnsRow({
        currentTime: 'pg/timestamptz-date@1',
      })
      .build();

    const result = await db.query(query);

    res.json({
      success: true,
      message: 'Database connection successful',
      data: result,
    });
  } catch (error) {
    console.error('Database error:', error);

    res.status(500).json({
      success: false,
      message: 'Database connection failed',
    });
  }
});

app.use(notFoundHandler);
app.use(errorHandler);

export { app };
export default app;

// Start server only when this module is executed directly. On Vercel the
// exported app is wrapped by the serverless function instead.
if (environment.nodeEnv !== "test" && !process.env.VERCEL) {
  const startServer = () => {
    const server = app.listen(PORT, () => {
      console.log(`DigiMart API running at http://localhost:${PORT}`);
      startExchangeRateScheduler();
    });

    const shutdown = (signal: string) => {
      console.log(`Received ${signal}; shutting down gracefully`);
      server.close((error) => {
        if (error) {
          console.error("Graceful shutdown failed", error);
          process.exitCode = 1;
        }
        process.exit();
      });
    };

    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));
  };

  void startServer();
}
