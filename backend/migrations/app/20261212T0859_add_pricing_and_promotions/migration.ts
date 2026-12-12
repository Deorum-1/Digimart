#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/b82daf54d0844b9c6786d3cdb5e6f9a97b25d8db95304f7b453b6d39c2c05f9c/contract';
import startContract from '../../snapshots/b82daf54d0844b9c6786d3cdb5e6f9a97b25d8db95304f7b453b6d39c2c05f9c/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c425e632d3c6b0682da7da8cec459caa7b6aa285bba246a4e8441aa8ee78d75d/contract';
import endContract from '../../snapshots/c425e632d3c6b0682da7da8cec459caa7b6aa285bba246a4e8441aa8ee78d75d/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'ExchangeRate',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('effectiveAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('rate', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('sourceCurrency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('targetCurrency', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'PriceList',
        columns: [
          col('code', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('currency', 'text', {
            notNull: true,
            default: lit('NGN'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('endAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('startAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'PriceListItem',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('minimumQty', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('price', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
          col('priceListId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('productId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Promotion',
        columns: [
          col('code', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('endAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('minimumAmount', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('startAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('type', 'text', {
            notNull: true,
            default: lit('PERCENTAGE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('usageLimit', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('usedCount', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('value', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('compareAtPrice', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('salePrice', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('sourceCurrency', 'text', {
          notNull: true,
          default: lit('NGN'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('sourcePrice', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'PriceList',
        constraint: 'PriceList_code_key',
        columns: ['code'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'PriceList',
        constraint: 'PriceList_name_key',
        columns: ['name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'PriceListItem',
        constraint: 'PriceListItem_priceListId_productId_minimumQty_key',
        columns: ['priceListId', 'productId', 'minimumQty'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Promotion',
        constraint: 'Promotion_code_key',
        columns: ['code'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExchangeRate',
        index: 'ExchangeRate_effectiveAt_idx_d8940e75',
        columns: ['effectiveAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ExchangeRate',
        index: 'ExchangeRate_sourceCurrency_targetCurrency_idx_dddb6c79',
        columns: ['sourceCurrency', 'targetCurrency'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PriceList',
        index: 'PriceList_isActive_idx_77fe3ba1',
        columns: ['isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PriceListItem',
        index: 'PriceListItem_priceListId_idx_43057e0f',
        columns: ['priceListId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PriceListItem',
        index: 'PriceListItem_productId_idx_5858600a',
        columns: ['productId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Promotion',
        index: 'Promotion_endAt_idx_5e9d9e87',
        columns: ['endAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Promotion',
        index: 'Promotion_isActive_idx_77fe3ba1',
        columns: ['isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Promotion',
        index: 'Promotion_startAt_idx_8b06bdbe',
        columns: ['startAt'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'PriceListItem',
        foreignKey: {
          name: 'PriceListItem_priceListId_fkey',
          columns: ['priceListId'],
          references: { schema: 'public', table: 'PriceList', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'PriceListItem',
        foreignKey: {
          name: 'PriceListItem_productId_fkey',
          columns: ['productId'],
          references: { schema: 'public', table: 'Product', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
