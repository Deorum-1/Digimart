import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL must point to the dedicated local test database");
}

const testDatabase = new URL(testDatabaseUrl);

if (
  !["localhost", "127.0.0.1", "::1"].includes(testDatabase.hostname) ||
  testDatabase.pathname !== "/digimart_phase1_test"
) {
  throw new Error(
    "Administration integration tests only run against localhost/digimart_phase1_test",
  );
}

process.env.DATABASE_URL = testDatabaseUrl;

let db: (typeof import("../src/prisma/db.js"))["db"];

const createUser = (email: string, role: string) =>
  db.orm.public.User.create({
    email,
    passwordHash: "integration-test-hash",
    firstName: "Integration",
    lastName: role,
    role,
  });

type JsonResponse = {
  success: boolean;
  message: string;
  data?: {
    id?: string;
    email?: string;
    role?: string;
    isActive?: boolean;
    lowStockThreshold?: number;
    newStock?: number;
    category?: { id: string };
    customer?: { email: string };
    summary?: { totalSpent: number };
    totalRevenue?: number;
    currency?: string;
  };
};

test("admin, customer, product, and category operations", async () => {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET must be configured for administration integration tests");
  }

  const [{ db: testDb }, { default: adminRoutes }, { default: categoryRoutes }, { default: manufacturerRoutes }, { default: inventoryRoutes }, { default: pricingRoutes }, { default: productRoutes }] =
    await Promise.all([
      import("../src/prisma/db.js"),
      import("../src/routes/admin.routes.js"),
      import("../src/routes/category.routes.js"),
      import("../src/routes/manufacturer.routes.js"),
      import("../src/routes/inventory.routes.js"),
      import("../src/routes/pricing.routes.js"),
      import("../src/routes/product.routes.js"),
    ]);
  db = testDb;

  const suffix = randomUUID();
  const admin = await createUser(`admin-${suffix}@example.test`, "ADMIN");
  const customer = await createUser(`customer-${suffix}@example.test`, "CUSTOMER");
  let createdAdminId: string | undefined;
  let categoryId: string | undefined;
  let manufacturerId: string | undefined;
  let productId: string | undefined;
  let warehouseId: string | undefined;
  let supplierId: string | undefined;
  let purchaseOrderId: string | undefined;
  let server: ReturnType<typeof createServer> | undefined;

  try {
    const app = express();
    app.use(express.json());
    app.use("/api/admin", adminRoutes);
    app.use("/api/categories", categoryRoutes);
    app.use("/api/manufacturers", manufacturerRoutes);
    app.use("/api/inventory", inventoryRoutes);
    app.use("/api/pricing", pricingRoutes);
    app.use("/api/products", productRoutes);
    server = createServer(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const adminToken = jwt.sign(
      { userId: admin.id, role: "ADMIN" },
      jwtSecret,
      {
        expiresIn: "5m",
        issuer: "digimart-api",
        audience: "digimart-client",
      },
    );
    const customerToken = jwt.sign(
      { userId: customer.id, role: "CUSTOMER" },
      jwtSecret,
      {
        expiresIn: "5m",
        issuer: "digimart-api",
        audience: "digimart-client",
      },
    );
    const adminHeaders = { authorization: `Bearer ${adminToken}` };

    const deniedDashboard = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { authorization: `Bearer ${customerToken}` },
    });
    assert.equal(deniedDashboard.status, 403);

    const dashboard = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: adminHeaders,
    });
    assert.equal(dashboard.status, 200);
    const dashboardBody = (await dashboard.json()) as JsonResponse;
    assert.equal(dashboardBody.success, true);
    assert.equal(dashboardBody.data?.currency, "NGN");
    assert.equal(typeof dashboardBody.data?.totalRevenue, "number");

    const exchangeRateResponse = await fetch(
      `${baseUrl}/api/pricing/exchange-rates`,
      {
        method: "POST",
        headers: { ...adminHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          sourceCurrency: "USD",
          targetCurrency: "NGN",
          rate: "1500",
        }),
      },
    );
    assert.equal(exchangeRateResponse.status, 201);

    const promotionResponse = await fetch(
      `${baseUrl}/api/pricing/promotions`,
      {
        method: "POST",
        headers: { ...adminHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          name: `Integration Promotion ${suffix}`,
          code: `SAVE-${suffix}`,
          type: "PERCENTAGE",
          value: 10,
          minimumAmount: 100,
        }),
      },
    );
    assert.equal(promotionResponse.status, 201);

    const promotionValidation = await fetch(
      `${baseUrl}/api/pricing/promotions/validate`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code: `SAVE-${suffix}`,
          amount: 500,
        }),
      },
    );
    assert.equal(promotionValidation.status, 200);

    const manufacturerResponse = await fetch(`${baseUrl}/api/manufacturers`, {
      method: "POST",
      headers: {
        ...adminHeaders,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: `Integration Manufacturer ${suffix}`,
        slug: `integration-manufacturer-${suffix}`,
        websiteUrl: "https://example.test",
      }),
    });
    assert.equal(manufacturerResponse.status, 201);
    const manufacturerBody = await manufacturerResponse.json() as JsonResponse;
    assert.ok(manufacturerBody.data?.id);
    manufacturerId = manufacturerBody.data.id;

    const customers = await fetch(
      `${baseUrl}/api/admin/customers?search=${encodeURIComponent(customer.email)}`,
      { headers: adminHeaders },
    );
    assert.equal(customers.status, 200);
    const customersBody = (await customers.json()) as {
      data: Array<{ id: string; email: string }>;
      pagination: { total: number };
    };
    assert.equal(customersBody.pagination.total, 1);
    assert.equal(customersBody.data[0].id, customer.id);

    const customerDetails = await fetch(
      `${baseUrl}/api/admin/customers/${customer.id}`,
      { headers: adminHeaders },
    );
    assert.equal(customerDetails.status, 200);
    const customerDetailsBody =
      (await customerDetails.json()) as JsonResponse;
    assert.equal(customerDetailsBody.data?.customer?.email, customer.email);
    assert.equal(customerDetailsBody.data?.summary?.totalSpent, 0);

    const categoryResponse = await fetch(`${baseUrl}/api/categories`, {
      method: "POST",
      headers: {
        ...adminHeaders,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: `Admin category ${suffix}`,
        slug: `admin-category-${suffix}`,
        isActive: true,
      }),
    });
    assert.equal(categoryResponse.status, 201);
    const categoryBody = (await categoryResponse.json()) as JsonResponse;
    assert.ok(categoryBody.data?.id);
    categoryId = categoryBody.data.id;

    const productResponse = await fetch(`${baseUrl}/api/products`, {
      method: "POST",
      headers: {
        ...adminHeaders,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        categoryId,
        manufacturerId,
        name: `Admin product ${suffix}`,
        slug: `admin-product-${suffix}`,
        sku: `ADMIN-TEST-${suffix}`,
        brand: "Integration",
        price: 5,
        stock: 3,
        lowStockThreshold: 2,
      }),
    });
    assert.equal(productResponse.status, 201);
    const productBody = (await productResponse.json()) as JsonResponse;
    assert.ok(productBody.data?.id);
    productId = productBody.data.id;
    assert.equal(productBody.data.lowStockThreshold, 2);

    const searchResponse = await fetch(
      `${baseUrl}/api/products/search?q=Admin&sort=price_asc&availability=in_stock&page=1&limit=10`,
    );
    assert.equal(searchResponse.status, 200);
    const searchBody = await searchResponse.json() as {
      success: boolean;
      pagination: { total: number };
    };
    assert.equal(searchBody.success, true);
    assert.ok(searchBody.pagination.total >= 1);

    const suggestionsResponse = await fetch(
      `${baseUrl}/api/products/suggestions?q=Admin`,
    );
    assert.equal(suggestionsResponse.status, 200);

    const warehouseResponse = await fetch(`${baseUrl}/api/inventory/warehouses`, {
      method: "POST",
      headers: { ...adminHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        name: `Integration Warehouse ${suffix}`,
        code: `WH-${suffix}`,
        city: "Lagos",
      }),
    });
    assert.equal(warehouseResponse.status, 201);
    const warehouseBody = await warehouseResponse.json() as JsonResponse;
    assert.ok(warehouseBody.data?.id);
    warehouseId = warehouseBody.data.id;

    const supplierResponse = await fetch(`${baseUrl}/api/inventory/suppliers`, {
      method: "POST",
      headers: { ...adminHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        name: `Integration Supplier ${suffix}`,
        code: `SUP-${suffix}`,
        email: `supplier-${suffix}@example.test`,
        leadTimeDays: 7,
      }),
    });
    assert.equal(supplierResponse.status, 201);
    const supplierBody = await supplierResponse.json() as JsonResponse;
    assert.ok(supplierBody.data?.id);
    supplierId = supplierBody.data.id;

    const purchaseOrderResponse = await fetch(
      `${baseUrl}/api/inventory/purchase-orders`,
      {
        method: "POST",
        headers: { ...adminHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          supplierId,
          warehouseId,
          poNumber: `PO-${suffix}`,
          items: [{ productId, quantity: 5, unitCost: "2.50" }],
        }),
      },
    );
    assert.equal(purchaseOrderResponse.status, 201);
    const purchaseOrderBody = await purchaseOrderResponse.json() as JsonResponse;
    assert.ok(purchaseOrderBody.data?.id);
    purchaseOrderId = purchaseOrderBody.data.id;

    const receiptResponse = await fetch(
      `${baseUrl}/api/inventory/purchase-orders/${purchaseOrderId}/receive`,
      {
        method: "POST",
        headers: { ...adminHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          receiptNumber: `GRN-${suffix}`,
          items: [{ productId, quantity: 2 }],
        }),
      },
    );
    assert.equal(receiptResponse.status, 201);

    const mediaResponse = await fetch(
      `${baseUrl}/api/products/${productId}/media`,
      {
        method: "POST",
        headers: { ...adminHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          url: "https://example.test/product.png",
          altText: "Integration product",
          sortOrder: 1,
        }),
      },
    );
    assert.equal(mediaResponse.status, 201);

    const specificationResponse = await fetch(
      `${baseUrl}/api/products/${productId}/specifications`,
      {
        method: "POST",
        headers: { ...adminHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          groupName: "Hardware",
          name: "Ports",
          value: "8",
          sortOrder: 1,
        }),
      },
    );
    assert.equal(specificationResponse.status, 201);

    const variantResponse = await fetch(
      `${baseUrl}/api/products/${productId}/variants`,
      {
        method: "POST",
        headers: { ...adminHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          name: "Standard",
          sku: `VARIANT-${suffix}`,
          price: "5.00",
          stock: 2,
        }),
      },
    );
    assert.equal(variantResponse.status, 201);

    const stockUpdate = await fetch(
      `${baseUrl}/api/products/${productId}/stock`,
      {
        method: "PATCH",
        headers: {
          ...adminHeaders,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          movementType: "OUT",
          quantity: 1,
          reason: "Administration integration test",
        }),
      },
    );
    assert.equal(stockUpdate.status, 200);
    const stockUpdateBody = (await stockUpdate.json()) as JsonResponse;
    assert.equal(stockUpdateBody.data?.newStock, 4);

    const invalidStockUpdate = await fetch(
      `${baseUrl}/api/products/${productId}/stock`,
      {
        method: "PATCH",
        headers: {
          ...adminHeaders,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          movementType: "OUT",
          quantity: 5,
          reason: "Should not overdraw stock",
        }),
      },
    );
    assert.equal(invalidStockUpdate.status, 400);

    const movements = await db.orm.public.InventoryMovement
      .where({ productId })
      .all();
    assert.deepEqual(
      movements.map((movement) => ({
        movementType: movement.movementType,
        previousStock: movement.previousStock,
        newStock: movement.newStock,
      })),
      [
        { movementType: "IN", previousStock: 0, newStock: 3 },
        { movementType: "OUT", previousStock: 5, newStock: 4 },
      ],
    );

    const categoryUpdate = await fetch(
      `${baseUrl}/api/categories/${categoryId}`,
      {
        method: "PUT",
        headers: {
          ...adminHeaders,
          "content-type": "application/json",
        },
        body: JSON.stringify({ description: "Updated by integration test" }),
      },
    );
    assert.equal(categoryUpdate.status, 200);

    const categoryDelete = await fetch(
      `${baseUrl}/api/categories/${categoryId}`,
      {
        method: "DELETE",
        headers: adminHeaders,
      },
    );
    assert.equal(categoryDelete.status, 409);

    const customerStatus = await fetch(
      `${baseUrl}/api/admin/customers/${customer.id}/status`,
      {
        method: "PATCH",
        headers: {
          ...adminHeaders,
          "content-type": "application/json",
        },
        body: JSON.stringify({ isActive: false }),
      },
    );
    assert.equal(customerStatus.status, 200);
    const customerStatusBody = (await customerStatus.json()) as JsonResponse;
    assert.equal(customerStatusBody.data?.isActive, false);

    const newAdminEmail = `created-admin-${suffix}@example.test`;
    const createdAdminResponse = await fetch(`${baseUrl}/api/admin/admins`, {
      method: "POST",
      headers: {
        ...adminHeaders,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        firstName: "Created",
        lastName: "Administrator",
        email: newAdminEmail,
        password: "A-strong-test-password",
      }),
    });
    assert.equal(createdAdminResponse.status, 201);
    const createdAdminBody = (await createdAdminResponse.json()) as JsonResponse;
    assert.ok(createdAdminBody.data?.id);
    assert.equal(createdAdminBody.data?.role, "ADMIN");
    createdAdminId = createdAdminBody.data.id;

    const createdAdminDetails = await fetch(
      `${baseUrl}/api/admin/admins/${createdAdminId}`,
      { headers: adminHeaders },
    );
    assert.equal(createdAdminDetails.status, 200);

    const duplicateAdmin = await fetch(`${baseUrl}/api/admin/admins`, {
      method: "POST",
      headers: {
        ...adminHeaders,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        firstName: "Duplicate",
        lastName: "Administrator",
        email: newAdminEmail,
        password: "A-strong-test-password",
      }),
    });
    assert.equal(duplicateAdmin.status, 409);

    const deactivateAdmin = await fetch(
      `${baseUrl}/api/admin/admins/${createdAdminId}/status`,
      {
        method: "PATCH",
        headers: {
          ...adminHeaders,
          "content-type": "application/json",
        },
        body: JSON.stringify({ isActive: false }),
      },
    );
    assert.equal(deactivateAdmin.status, 200);

    const selfDeactivate = await fetch(
      `${baseUrl}/api/admin/admins/${admin.id}/status`,
      {
        method: "PATCH",
        headers: {
          ...adminHeaders,
          "content-type": "application/json",
        },
        body: JSON.stringify({ isActive: false }),
      },
    );
    assert.equal(selfDeactivate.status, 400);

    const activityLogs = await fetch(
      `${baseUrl}/api/admin/activity-logs?adminId=${admin.id}&resourceType=PRODUCT`,
      { headers: adminHeaders },
    );
    assert.equal(activityLogs.status, 200);
    const activityLogsBody = (await activityLogs.json()) as {
      data: Array<{ id: string; resourceId: string }>;
    };
    assert.ok(activityLogsBody.data.some((log) => log.resourceId === productId));
    const productLog = activityLogsBody.data.find(
      (log) => log.resourceId === productId,
    );
    assert.ok(productLog);

    const activityLogDetails = await fetch(
      `${baseUrl}/api/admin/activity-logs/${productLog.id}`,
      { headers: adminHeaders },
    );
    assert.equal(activityLogDetails.status, 200);

    const recentOrders = await fetch(
      `${baseUrl}/api/admin/recent-orders?limit=5`,
      { headers: adminHeaders },
    );
    assert.equal(recentOrders.status, 200);

    const topProducts = await fetch(
      `${baseUrl}/api/admin/top-products?limit=5`,
      { headers: adminHeaders },
    );
    assert.equal(topProducts.status, 200);
  } finally {
    if (server) {
      const listeningServer = server;
      await new Promise<void>((resolve, reject) => {
        listeningServer.close((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
    }

    if (productId) {
      const balances = await db.orm.public.InventoryBalance
        .where({ productId })
        .all();
      for (const balance of balances) {
        await db.orm.public.InventoryBalance
          .where({ id: balance.id })
          .delete();
      }

      const supplierProducts = await db.orm.public.SupplierProduct
        .where({ productId })
        .all();
      for (const supplierProduct of supplierProducts) {
        await db.orm.public.SupplierProduct
          .where({ id: supplierProduct.id })
          .delete();
      }

      const movements = await db.orm.public.InventoryMovement
        .where({ productId })
        .all();

      for (const movement of movements) {
        await db.orm.public.InventoryMovement
          .where({ id: movement.id })
          .delete();
      }

    }

    if (purchaseOrderId) {
      const receiptItems = await db.orm.public.GoodsReceipt
        .where({ purchaseOrderId })
        .all();
      for (const receipt of receiptItems) {
        await db.orm.public.GoodsReceipt
          .where({ id: receipt.id })
          .delete();
      }

      const poItems = await db.orm.public.PurchaseOrderItem
        .where({ purchaseOrderId })
        .all();
      for (const item of poItems) {
        await db.orm.public.PurchaseOrderItem
          .where({ id: item.id })
          .delete();
      }
      await db.orm.public.PurchaseOrder
        .where({ id: purchaseOrderId })
        .delete();
    }

    if (productId) {
      await db.orm.public.Product.where({ id: productId }).delete();
    }

    if (supplierId) {
      await db.orm.public.Supplier
        .where({ id: supplierId })
        .delete();
    }

    if (warehouseId) {
      await db.orm.public.Warehouse
        .where({ id: warehouseId })
        .delete();
    }

    const exchangeRates = await db.orm.public.ExchangeRate
      .where({ sourceCurrency: "USD", targetCurrency: "NGN" })
      .all();
    for (const exchangeRate of exchangeRates) {
      await db.orm.public.ExchangeRate
        .where({ id: exchangeRate.id })
        .delete();
    }

    const promotions = await db.orm.public.Promotion
      .all();
    for (const promotion of promotions) {
      if (promotion.name.includes(suffix)) {
        await db.orm.public.Promotion
          .where({ id: promotion.id })
          .delete();
      }
    }

    if (manufacturerId) {
      await db.orm.public.Manufacturer
        .where({ id: manufacturerId })
        .delete();
    }

    if (categoryId) {
      await db.orm.public.Category.where({ id: categoryId }).delete();
    }

    const activityLogs = await db.orm.public.AdminActivityLog
      .where({ adminId: admin.id })
      .all();

    for (const activityLog of activityLogs) {
      await db.orm.public.AdminActivityLog
        .where({ id: activityLog.id })
        .delete();
    }

    if (createdAdminId) {
      await db.orm.public.User.where({ id: createdAdminId }).delete();
    }

    await db.orm.public.User.where({ id: customer.id }).delete();
    await db.orm.public.User.where({ id: admin.id }).delete();
  }
});
