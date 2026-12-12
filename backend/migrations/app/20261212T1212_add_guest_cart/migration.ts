#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/7be9d5cab917bacbf72707eb8b6a1e58f8982ada72a79b74fb94f3b515483758/contract';
import endContract from '../../snapshots/7be9d5cab917bacbf72707eb8b6a1e58f8982ada72a79b74fb94f3b515483758/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/7fa3cd46bba11d17737c946947fee4cd7dbebb1f947149fc0029b18f7843b874/contract';
import startContract from '../../snapshots/7fa3cd46bba11d17737c946947fee4cd7dbebb1f947149fc0029b18f7843b874/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'GuestCart',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('guestKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'GuestCartItem',
        columns: [
          col('cartId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('productId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('quantity', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'GuestCart',
        constraint: 'GuestCart_guestKey_key',
        columns: ['guestKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'GuestCartItem',
        constraint: 'GuestCartItem_cartId_productId_key',
        columns: ['cartId', 'productId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'GuestCart',
        index: 'GuestCart_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'GuestCartItem',
        index: 'GuestCartItem_cartId_idx_79939295',
        columns: ['cartId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'GuestCartItem',
        index: 'GuestCartItem_productId_idx_5858600a',
        columns: ['productId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'GuestCartItem',
        foreignKey: {
          name: 'GuestCartItem_cartId_fkey',
          columns: ['cartId'],
          references: { schema: 'public', table: 'GuestCart', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
