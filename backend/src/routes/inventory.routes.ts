import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { db } from "../prisma/db.js";
import { logAdminActivity } from "../utils/admin-activity-log.js";

const router = Router();
router.use(authenticate, authorize("ADMIN"));

const transactionErrorResponse = (
  res: import("express").Response,
  error: unknown,
) => {
  const message = error instanceof Error ? error.message : "";
  const response =
    message === "PURCHASE_ORDER_NOT_FOUND"
      ? { status: 404, message: "Purchase order not found" }
      : message === "PURCHASE_ORDER_ITEM_NOT_FOUND"
        ? { status: 404, message: "Purchase order item not found" }
        : message === "RECEIPT_QUANTITY_EXCEEDS_ORDER"
          ? { status: 400, message: "Receipt quantity exceeds the ordered quantity" }
          : message === "PURCHASE_ORDER_NOT_RECEIVABLE"
            ? { status: 409, message: "Purchase order cannot receive more stock" }
            : message === "INVALID_PURCHASE_ORDER_ITEM" ||
                message === "INVALID_RECEIPT_ITEM"
              ? { status: 400, message: "Invalid purchase-order or receipt item" }
              : { status: 500, message: "Inventory transaction failed" };
  res.status(response.status).json({ success: false, message: response.message });
};

router.get("/warehouses", async (_req, res) => {
  const warehouses = await db.orm.public.Warehouse.limit(200).all();
  res.json({ success: true, message: "Warehouses fetched successfully", data: warehouses });
});

router.post("/warehouses", async (req, res) => {
  const { name, code, address, city, state, country, isActive } = req.body;
  if (typeof name !== "string" || !name.trim() || typeof code !== "string" || !code.trim()) {
    res.status(400).json({ success: false, message: "Warehouse name and code are required" });
    return;
  }
  const warehouse = await db.orm.public.Warehouse.create({
    name: name.trim(),
    code: code.trim().toUpperCase(),
    address: address ?? null,
    city: city ?? null,
    state: state ?? null,
    country: country ?? "Nigeria",
    isActive: typeof isActive === "boolean" ? isActive : true,
  });
  res.status(201).json({ success: true, message: "Warehouse created successfully", data: warehouse });
});

router.get("/suppliers", async (_req, res) => {
  const suppliers = await db.orm.public.Supplier.limit(200).all();
  res.json({ success: true, message: "Suppliers fetched successfully", data: suppliers });
});

router.post("/suppliers", async (req, res) => {
  const { name, code, email, phone, website, address, leadTimeDays, isActive } = req.body;
  if (typeof name !== "string" || !name.trim() || typeof code !== "string" || !code.trim()) {
    res.status(400).json({ success: false, message: "Supplier name and code are required" });
    return;
  }
  if (leadTimeDays !== undefined && (!Number.isInteger(leadTimeDays) || leadTimeDays < 0)) {
    res.status(400).json({ success: false, message: "Lead time must be a non-negative integer" });
    return;
  }
  const supplier = await db.orm.public.Supplier.create({
    name: name.trim(),
    code: code.trim().toUpperCase(),
    email: email ?? null,
    phone: phone ?? null,
    website: website ?? null,
    address: address ?? null,
    leadTimeDays: leadTimeDays ?? 0,
    isActive: typeof isActive === "boolean" ? isActive : true,
  });
  res.status(201).json({ success: true, message: "Supplier created successfully", data: supplier });
});

router.post("/supplier-products", async (req, res) => {
  const { supplierId, productId, supplierSku, costPrice, leadTimeDays, isPreferred } = req.body;
  if (!supplierId || !productId || typeof supplierSku !== "string" || !supplierSku.trim()) {
    res.status(400).json({ success: false, message: "Supplier, product and supplier SKU are required" });
    return;
  }
  const cost = Number(costPrice);
  if (!Number.isFinite(cost) || cost < 0) {
    res.status(400).json({ success: false, message: "Cost price must be a non-negative number" });
    return;
  }
  const mapping = await db.orm.public.SupplierProduct.create({
    supplierId,
    productId,
    supplierSku: supplierSku.trim(),
    costPrice: cost.toFixed(2),
    leadTimeDays: Number.isInteger(leadTimeDays) && leadTimeDays >= 0 ? leadTimeDays : 0,
    isPreferred: typeof isPreferred === "boolean" ? isPreferred : false,
  });
  res.status(201).json({ success: true, message: "Supplier product mapping created", data: mapping });
});

router.get("/balances", async (req, res) => {
  const warehouseId = String(req.query.warehouseId ?? "").trim();
  const productId = String(req.query.productId ?? "").trim();
  let balances = await db.orm.public.InventoryBalance.limit(500).all();
  balances = balances.filter((balance) =>
    (!warehouseId || balance.warehouseId === warehouseId) &&
    (!productId || balance.productId === productId),
  );
  res.json({
    success: true,
    message: "Inventory balances fetched successfully",
    data: balances,
  });
});

router.post("/balances", async (req, res) => {
  const { warehouseId, productId, quantity, lowStockThreshold } = req.body;
  if (!warehouseId || !productId) {
    res.status(400).json({ success: false, message: "Warehouse and product are required" });
    return;
  }
  if (!Number.isInteger(quantity) || quantity < 0) {
    res.status(400).json({ success: false, message: "Balance quantity must be a non-negative integer" });
    return;
  }
  if (lowStockThreshold !== undefined && (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0)) {
    res.status(400).json({ success: false, message: "Low-stock threshold must be a non-negative integer" });
    return;
  }

  const existing = await db.orm.public.InventoryBalance
    .where({ warehouseId, productId })
    .first();
  const balance = existing
    ? await db.orm.public.InventoryBalance
        .where({ id: existing.id })
        .update({
          quantity,
          ...(lowStockThreshold !== undefined && { lowStockThreshold }),
        })
    : await db.orm.public.InventoryBalance.create({
        warehouseId,
        productId,
        quantity,
        reserved: 0,
        lowStockThreshold: lowStockThreshold ?? 5,
      });

  res.json({ success: true, message: "Inventory balance saved", data: balance });
});

router.post("/purchase-orders", async (req, res) => {
  const { supplierId, warehouseId, poNumber, notes, items } = req.body;
  if (
    !supplierId ||
    !warehouseId ||
    typeof poNumber !== "string" ||
    !poNumber.trim() ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    res.status(400).json({
      success: false,
      message: "Supplier, warehouse, PO number and at least one item are required",
    });
    return;
  }

  try {
    const purchaseOrder = await db.transaction(async (tx) => {
      const created = await tx.orm.public.PurchaseOrder.create({
        supplierId,
        warehouseId,
        poNumber: poNumber.trim().toUpperCase(),
        status: "DRAFT",
        notes: notes ?? null,
      });
      for (const item of items) {
        const quantity = Number(item.quantity);
        const unitCost = Number(item.unitCost);
        if (!item.productId || !Number.isInteger(quantity) || quantity <= 0 ||
            !Number.isFinite(unitCost) || unitCost < 0) {
          throw new Error("INVALID_PURCHASE_ORDER_ITEM");
        }
        await tx.orm.public.PurchaseOrderItem.create({
          purchaseOrderId: created.id,
          productId: item.productId,
          quantity,
          receivedQuantity: 0,
          unitCost: unitCost.toFixed(2),
        });
      }
      return created;
    });

    res.status(201).json({
      success: true,
      message: "Purchase order created",
      data: purchaseOrder,
    });
  } catch (error) {
    transactionErrorResponse(res, error);
  }
});

router.post("/purchase-orders/:id/receive", async (req, res) => {
  const { receiptNumber, notes, items } = req.body;
  if (
    typeof receiptNumber !== "string" ||
    !receiptNumber.trim() ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    res.status(400).json({
      success: false,
      message: "Receipt number and at least one received item are required",
    });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const purchaseOrder = await tx.orm.public.PurchaseOrder
        .where({ id: req.params.id })
        .first();
    if (!purchaseOrder) {
      throw new Error("PURCHASE_ORDER_NOT_FOUND");
    }
    if (purchaseOrder.status === "CANCELLED" || purchaseOrder.status === "RECEIVED") {
      throw new Error("PURCHASE_ORDER_NOT_RECEIVABLE");
    }

    const receipt = await tx.orm.public.GoodsReceipt.create({
      purchaseOrderId: purchaseOrder.id,
      receiptNumber: receiptNumber.trim().toUpperCase(),
      notes: notes ?? null,
    });

    let fullyReceived = true;
    for (const receivedItem of items) {
      const quantity = Number(receivedItem.quantity);
      if (!receivedItem.productId || !Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("INVALID_RECEIPT_ITEM");
      }
      const poItem = await tx.orm.public.PurchaseOrderItem
        .where({
          purchaseOrderId: purchaseOrder.id,
          productId: receivedItem.productId,
        })
        .first();
      if (!poItem) {
        throw new Error("PURCHASE_ORDER_ITEM_NOT_FOUND");
      }
      const remaining = poItem.quantity - poItem.receivedQuantity;
      if (quantity > remaining) {
        throw new Error("RECEIPT_QUANTITY_EXCEEDS_ORDER");
      }
      const newReceivedQuantity = poItem.receivedQuantity + quantity;
      await tx.orm.public.PurchaseOrderItem
        .where({ id: poItem.id })
        .update({ receivedQuantity: newReceivedQuantity });

      let balance = await tx.orm.public.InventoryBalance
        .where({ warehouseId: purchaseOrder.warehouseId, productId: poItem.productId })
        .first();
      if (balance) {
        await tx.orm.public.InventoryBalance
          .where({ id: balance.id })
          .update({ quantity: balance.quantity + quantity });
      } else {
        balance = await tx.orm.public.InventoryBalance.create({
          warehouseId: purchaseOrder.warehouseId,
          productId: poItem.productId,
          quantity,
          reserved: 0,
          lowStockThreshold: 5,
        });
      }

      const product = await tx.orm.public.Product
        .where({ id: poItem.productId })
        .first();
      if (product) {
        await tx.orm.public.Product
          .where({ id: product.id })
          .update({ stock: product.stock + quantity });
      }

      if (newReceivedQuantity < poItem.quantity) {
        fullyReceived = false;
      }
    }

    const allItems = await tx.orm.public.PurchaseOrderItem
      .where({ purchaseOrderId: purchaseOrder.id })
      .all();
    if (allItems.some((item) => item.receivedQuantity < item.quantity)) {
      fullyReceived = false;
    }

    await tx.orm.public.PurchaseOrder
      .where({ id: purchaseOrder.id })
      .update({ status: fullyReceived ? "RECEIVED" : "PARTIALLY_RECEIVED" });
      return receipt;
    });

    res.status(201).json({
      success: true,
      message: "Goods receipt posted successfully",
      data: result,
    });
  } catch (error) {
    transactionErrorResponse(res, error);
  }
});

export default router;
