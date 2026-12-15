#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/7be9d5cab917bacbf72707eb8b6a1e58f8982ada72a79b74fb94f3b515483758/contract';
import startContract from '../../snapshots/7be9d5cab917bacbf72707eb8b6a1e58f8982ada72a79b74fb94f3b515483758/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/d7a3f2daac38da8f6457010dffa3b0d8d4efb43e02e723728c9c31c3dc943fbb/contract';
import endContract from '../../snapshots/d7a3f2daac38da8f6457010dffa3b0d8d4efb43e02e723728c9c31c3dc943fbb/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'CompareItem',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('productId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('userId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'CompareItem',
        constraint: 'CompareItem_userId_productId_key',
        columns: ['userId', 'productId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CompareItem',
        index: 'CompareItem_productId_idx_5858600a',
        columns: ['productId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CompareItem',
        index: 'CompareItem_userId_idx_a489d58a',
        columns: ['userId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
