#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/95be4e03b95d3e0ae00987e35175335f2383b799f001570d8b324be6ffe1386b/contract';
import endContract from '../../snapshots/95be4e03b95d3e0ae00987e35175335f2383b799f001570d8b324be6ffe1386b/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/cbfa735d7f9b0abf78c69e0c87405fe2b48058e2af8d0d617dcab7061b3d16a5/contract';
import startContract from '../../snapshots/cbfa735d7f9b0abf78c69e0c87405fe2b48058e2af8d0d617dcab7061b3d16a5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'SupportTicket',
        columns: [
          col('assignedAdminId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('category', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('customerId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('priority', 'text', {
            notNull: true,
            default: lit('MEDIUM'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('OPEN'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('subject', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'SupportTicketMessage',
        columns: [
          col('authorId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('isInternal', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('message', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ticketId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SupportTicket',
        index: 'SupportTicket_assignedAdminId_idx_7fadc709',
        columns: ['assignedAdminId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SupportTicket',
        index: 'SupportTicket_customerId_idx_b2a8a46c',
        columns: ['customerId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SupportTicket',
        index: 'SupportTicket_priority_idx_745dc344',
        columns: ['priority'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SupportTicket',
        index: 'SupportTicket_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SupportTicketMessage',
        index: 'SupportTicketMessage_authorId_idx_e47547ed',
        columns: ['authorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SupportTicketMessage',
        index: 'SupportTicketMessage_ticketId_idx_2fe526c3',
        columns: ['ticketId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SupportTicket',
        foreignKey: {
          name: 'SupportTicket_assignedAdminId_fkey',
          columns: ['assignedAdminId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SupportTicket',
        foreignKey: {
          name: 'SupportTicket_customerId_fkey',
          columns: ['customerId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SupportTicketMessage',
        foreignKey: {
          name: 'SupportTicketMessage_authorId_fkey',
          columns: ['authorId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SupportTicketMessage',
        foreignKey: {
          name: 'SupportTicketMessage_ticketId_fkey',
          columns: ['ticketId'],
          references: { schema: 'public', table: 'SupportTicket', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
