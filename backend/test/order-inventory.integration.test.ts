import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must point to the dedicated local test database");
}

const testDatabase = new URL(databaseUrl);

if (
  !["localhost", "127.0.0.1", "::1"].includes(testDatabase.hostname) ||
  testDatabase.pathname !== "/digimart_phase1_test"
) {
  throw new Error(
    "Order integration tests only run against localhost/digimart_phase1_test",
  );
}

let db: (typeof import("../src/prisma/db.js"))["db"];

type OrderResponse = {
  success: boolean;
  message: string;
  data?: {
    order?: {
      id: string;
      orderNumber: string;
      status: string;
      shippingCost: string;
      taxAmount: string;
    };
  };
};

const createCustomer = (email: string) =>
  db.orm.public.User.create({
    email,
    passwordHash: "integration-test-hash",
    firstName: "Integration",
    lastName: "Customer",
    role: "CUSTOMER",
  });

const createAddress = (userId: string) =>
  db.orm.public.Address.create({
    userId,
    fullName: "Integration Customer",
    phone: "0000000000",
    street: "Test Street",
    city: "Test City",
    state: "Test State",
  });

const createCart = (userId: string) =>
  db.orm.public.Cart.create({ userId });

test("concurrent checkout cannot oversell and duplicate cancellation restores stock once", async () => {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET must be configured for order integration tests");
  }

  const [{ db: testDb }, { default: orderRoutes }, { default: fulfilmentRoutes }] = await Promise.all([
    import("../src/prisma/db.js"),
    import("../src/routes/order.routes.js"),
    import("../src/routes/fulfilment.routes.js"),
  ]);
  db = testDb;

  const suffix = randomUUID();
  const users: Awaited<ReturnType<typeof createCustomer>>[] = [];
  const addresses: Awaited<ReturnType<typeof createAddress>>[] = [];
  const carts: Awaited<ReturnType<typeof createCart>>[] = [];
  let categoryId: string | undefined;
  let productId: string | undefined;
  let server: ReturnType<typeof createServer> | undefined;
  const orderIds: string[] = [];

  try {
    const category = await db.orm.public.Category.create({
      name: `Integration ${suffix}`,
      slug: `integration-${suffix}`,
    });
    categoryId = category.id;

    const product = await db.orm.public.Product.create({
      categoryId,
      name: `Concurrency product ${suffix}`,
      slug: `concurrency-product-${suffix}`,
      sku: `TEST-${suffix}`,
      brand: "Integration",
      price: "1.00",
      stock: 1,
    });
    productId = product.id;

    for (const index of [1, 2]) {
      const user = await createCustomer(`integration-${index}-${suffix}@example.test`);
      users.push(user);

      const address = await createAddress(user.id);
      addresses.push(address);

      const cart = await createCart(user.id);
      carts.push(cart);

      await db.orm.public.CartItem.create({
        cartId: cart.id,
        productId: product.id,
        quantity: 1,
      });
    }

    const app = express();
    app.use(express.json());
    app.use("/api/orders", orderRoutes);
    app.use("/api/fulfilment", fulfilmentRoutes);
    server = createServer(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}/api/orders`;

    const sendOrder = async (index: number, idempotencyKey: string) => {
      const token = jwt.sign(
        { userId: users[index].id, role: "CUSTOMER" },
        jwtSecret,
        {
          expiresIn: "5m",
          issuer: "digimart-api",
          audience: "digimart-client",
        },
      );

      const response = await fetch(baseUrl, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ addressId: addresses[index].id }),
      });

      return {
        status: response.status,
        body: (await response.json()) as OrderResponse,
        token,
      };
    };

    const feeTamperingToken = jwt.sign(
      { userId: users[0].id, role: "CUSTOMER" },
      process.env.JWT_SECRET!,
      {
        expiresIn: "5m",
        issuer: "digimart-api",
        audience: "digimart-client",
      },
    );
    const feeTamperingResponse = await fetch(baseUrl, {
      method: "POST",
      headers: {
        authorization: `Bearer ${feeTamperingToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        addressId: addresses[0].id,
        shippingCost: 0,
        taxAmount: 0,
      }),
    });
    assert.equal(feeTamperingResponse.status, 400);

    const checkoutIdempotencyKeys = [
      `checkout-${suffix}-1`,
      `checkout-${suffix}-2`,
    ];
    const checkoutResults = await Promise.all([
      sendOrder(0, checkoutIdempotencyKeys[0]),
      sendOrder(1, checkoutIdempotencyKeys[1]),
    ]);
    assert.deepEqual(
      checkoutResults.map((result) => result.status).sort(),
      [201, 400],
    );

    const successfulCheckout = checkoutResults.find(
      (result) => result.status === 201,
    );
    assert.ok(successfulCheckout?.body.data?.order);
    const order = successfulCheckout.body.data.order;
    orderIds.push(order.id);
    assert.equal(Number(order.shippingCost), 0);
    assert.equal(Number(order.taxAmount), 0);

    const fulfilmentUrl =
      baseUrl.replace("/api/orders", "/api/fulfilment");
    const rmaResponse = await fetch(
      `${fulfilmentUrl}/orders/${order.id}/rma`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${successfulCheckout.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ reason: "Integration test return" }),
      },
    );
    assert.equal(rmaResponse.status, 201);

    const warrantyResponse = await fetch(
      `${fulfilmentUrl}/orders/${order.id}/warranty`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${successfulCheckout.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          productId,
          description: "Integration test warranty claim",
        }),
      },
    );
    assert.equal(warrantyResponse.status, 201);

    const successfulIndex = checkoutResults.indexOf(successfulCheckout);
    const idempotencyKey = checkoutIdempotencyKeys[successfulIndex];
    const retryResponse = await fetch(baseUrl, {
      method: "POST",
      headers: {
        authorization: `Bearer ${successfulCheckout.token}`,
        "content-type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ addressId: addresses[successfulIndex].id }),
    });
    assert.equal(retryResponse.status, 201);

    const retryBody = await retryResponse.json() as OrderResponse;
    assert.equal(retryBody.data?.order?.id, order.id);

    const cancelOrder = () =>
      fetch(`${baseUrl}/${order.id}/cancel`, {
        method: "PATCH",
        headers: {
          authorization: `Bearer ${successfulCheckout.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      });

    const cancellationResults = await Promise.all([
      cancelOrder(),
      cancelOrder(),
    ]);
    assert.deepEqual(
      cancellationResults.map((response) => response.status).sort(),
      [200, 400],
    );

    const updatedProduct = await db.orm.public.Product
      .where({ id: product.id })
      .first();
    assert.ok(updatedProduct);
    assert.equal(updatedProduct.stock, 1);

    const updatedOrder = await db.orm.public.Order
      .where({ id: order.id })
      .first();
    const updatedPayment = await db.orm.public.Payment
      .where({ orderId: order.id })
      .first();
    assert.equal(updatedOrder?.status, "CANCELLED");
    assert.equal(updatedPayment?.status, "CANCELLED");

    const movements = await db.orm.public.InventoryMovement
      .where({ productId: product.id, reference: order.orderNumber })
      .all();
    assert.deepEqual(
      movements.map((movement) => ({
        movementType: movement.movementType,
        previousStock: movement.previousStock,
        newStock: movement.newStock,
      })),
      [
        { movementType: "OUT", previousStock: 1, newStock: 0 },
        { movementType: "RETURN", previousStock: 0, newStock: 1 },
      ],
    );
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

    for (const orderId of orderIds) {
      const warrantyClaims = await db.orm.public.WarrantyClaim
        .where({ orderId })
        .all();
      for (const claim of warrantyClaims) {
        await db.orm.public.WarrantyClaim
          .where({ id: claim.id })
          .delete();
      }
      await db.orm.public.Payment.where({ orderId }).delete();
      await db.orm.public.OrderItem.where({ orderId }).delete();
      await db.orm.public.Order.where({ id: orderId }).delete();
    }

    if (productId) {
      const movements = await db.orm.public.InventoryMovement
        .where({ productId })
        .all();

      for (const movement of movements) {
        await db.orm.public.InventoryMovement
          .where({ id: movement.id })
          .delete();
      }
    }

    for (const cart of carts) {
      await db.orm.public.CartItem.where({ cartId: cart.id }).delete();
      await db.orm.public.Cart.where({ id: cart.id }).delete();
    }

    for (const address of addresses) {
      await db.orm.public.Address.where({ id: address.id }).delete();
    }

    for (const user of users) {
      await db.orm.public.User.where({ id: user.id }).delete();
    }

    if (productId) {
      await db.orm.public.Product.where({ id: productId }).delete();
    }

    if (categoryId) {
      await db.orm.public.Category.where({ id: categoryId }).delete();
    }
  }
});
