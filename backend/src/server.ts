import addressRoutes from "./routes/address.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import productRoutes from './routes/product.routes.js';
import authRoutes from './routes/auth.routes.js';
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import { db } from './prisma/db.js';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json" })
);

app.use(express.json());
app.use('/api/products', productRoutes);
app.use("/api/categories", categoryRoutes);
app.use('/api/auth', authRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/admin", adminRoutes);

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
  });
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


// Start server
app.listen(PORT, () => {
  console.log(`DigiMart API running at http://localhost:${PORT}`);
});
