#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/0653f1777a166814d43446f83d28fdf102ba660dc0d777735d65542479c3a84d/contract';
import startContract from '../../snapshots/0653f1777a166814d43446f83d28fdf102ba660dc0d777735d65542479c3a84d/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/903495930a149303961b64d9b61fb6fcb8fd2a96b91dd1735cb28878c96f637b/contract';
import endContract from '../../snapshots/903495930a149303961b64d9b61fb6fcb8fd2a96b91dd1735cb28878c96f637b/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'SupportTicketAttachment',
        column: col('checksumSha256', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'SupportTicketAttachment',
        column: col('scanResult', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'SupportTicketAttachment',
        column: col('scanStatus', 'text', {
          notNull: true,
          default: lit('PENDING'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
