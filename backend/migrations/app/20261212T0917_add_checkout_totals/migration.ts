#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/9f4eb31f89c3b371f3a71b6061fd60700d9a8efa30fd08a98abfca2fd554f840/contract';
import startContract from '../../snapshots/9f4eb31f89c3b371f3a71b6061fd60700d9a8efa30fd08a98abfca2fd554f840/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/db868bbc10bf7f04dc0fdd6a31d0ed2ec20aeae0d942637b5967e2cb8f090928/contract';
import endContract from '../../snapshots/db868bbc10bf7f04dc0fdd6a31d0ed2ec20aeae0d942637b5967e2cb8f090928/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('discountAmount', 'numeric', {
          notNull: true,
          default: lit('0'),
          codecRef: { codecId: 'pg/numeric@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('idempotencyKey', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('promotionCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('shippingCost', 'numeric', {
          notNull: true,
          default: lit('0'),
          codecRef: { codecId: 'pg/numeric@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('taxAmount', 'numeric', {
          notNull: true,
          default: lit('0'),
          codecRef: { codecId: 'pg/numeric@1' },
        }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'Order',
        constraint: 'Order_idempotencyKey_key',
        columns: ['idempotencyKey'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
