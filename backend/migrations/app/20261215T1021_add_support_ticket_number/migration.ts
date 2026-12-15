#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/5ec4ae0a7ea9dfe5c94e47722711384b4c01b9026a1e9c6249040bd9a3b9d1a9/contract';
import endContract from '../../snapshots/5ec4ae0a7ea9dfe5c94e47722711384b4c01b9026a1e9c6249040bd9a3b9d1a9/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d7a3f2daac38da8f6457010dffa3b0d8d4efb43e02e723728c9c31c3dc943fbb/contract';
import startContract from '../../snapshots/d7a3f2daac38da8f6457010dffa3b0d8d4efb43e02e723728c9c31c3dc943fbb/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'SupportTicket',
        column: col('ticketNumber', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'SupportTicket',
        constraint: 'SupportTicket_ticketNumber_key',
        columns: ['ticketNumber'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
