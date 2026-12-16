#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/5bbb13c7a0f223bf93821a0e451b1cbae4bf98c7a310d3118fd0e3b3e5406a1a/contract';
import endContract from '../../snapshots/5bbb13c7a0f223bf93821a0e451b1cbae4bf98c7a310d3118fd0e3b3e5406a1a/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/5ec4ae0a7ea9dfe5c94e47722711384b4c01b9026a1e9c6249040bd9a3b9d1a9/contract';
import startContract from '../../snapshots/5ec4ae0a7ea9dfe5c94e47722711384b4c01b9026a1e9c6249040bd9a3b9d1a9/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Brand',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('logoUrl', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('slug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('brandId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('fxRateUsed', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('priceSource', 'text', {
          notNull: true,
          default: lit('manual'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('priceUpdatedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('priceUsdSource', 'numeric', { codecRef: { codecId: 'pg/numeric@1' } }),
      }),
      this.dropNotNull({ schema: 'public', table: 'Product', column: 'categoryId' }),
      this.addUnique({
        schema: 'public',
        table: 'Brand',
        constraint: 'Brand_name_key',
        columns: ['name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Brand',
        constraint: 'Brand_slug_key',
        columns: ['slug'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Product',
        index: 'Product_brandId_idx_02e95397',
        columns: ['brandId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Product',
        foreignKey: {
          name: 'Product_brandId_fkey',
          columns: ['brandId'],
          references: { schema: 'public', table: 'Brand', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
