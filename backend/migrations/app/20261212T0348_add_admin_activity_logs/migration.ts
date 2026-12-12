#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/342b7cf70fa804adb7e829130c5ed2520550f5882c475a8383184a6ce7546f72/contract';
import startContract from '../../snapshots/342b7cf70fa804adb7e829130c5ed2520550f5882c475a8383184a6ce7546f72/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/5e5566d254d18ffbc003b287e55695ab9682ed64fb39f9475c99b42e6f5d5092/contract';
import endContract from '../../snapshots/5e5566d254d18ffbc003b287e55695ab9682ed64fb39f9475c99b42e6f5d5092/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'AdminActivityLog',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('adminId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('ipAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('resourceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('resourceType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userAgent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AdminActivityLog',
        index: 'AdminActivityLog_action_idx_cd0d2116',
        columns: ['action'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AdminActivityLog',
        index: 'AdminActivityLog_adminId_idx_530179db',
        columns: ['adminId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AdminActivityLog',
        index: 'AdminActivityLog_createdAt_idx_9575dbd7',
        columns: ['createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AdminActivityLog',
        index: 'AdminActivityLog_resourceType_idx_f51b99bd',
        columns: ['resourceType'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AdminActivityLog',
        foreignKey: {
          name: 'AdminActivityLog_adminId_fkey',
          columns: ['adminId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
