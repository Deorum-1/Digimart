#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/9f4eb31f89c3b371f3a71b6061fd60700d9a8efa30fd08a98abfca2fd554f840/contract';
import endContract from '../../snapshots/9f4eb31f89c3b371f3a71b6061fd60700d9a8efa30fd08a98abfca2fd554f840/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/c425e632d3c6b0682da7da8cec459caa7b6aa285bba246a4e8441aa8ee78d75d/contract';
import startContract from '../../snapshots/c425e632d3c6b0682da7da8cec459caa7b6aa285bba246a4e8441aa8ee78d75d/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Business',
        columns: [
          col('businessType', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('companySize', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('industry', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('legalName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('operationalAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('phone', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('registeredAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('registrationNumber', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('tradingName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('verificationStatus', 'text', {
            notNull: true,
            default: lit('NOT_SUBMITTED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('website', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'BusinessMember',
        columns: [
          col('businessId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('role', 'text', {
            notNull: true,
            default: lit('EMPLOYEE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Quote',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deliveryCost', 'numeric', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('expiresAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('notes', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('quoteNumber', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rfqId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('DRAFT'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('taxAmount', 'numeric', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/numeric@1' },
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
        table: 'QuoteItem',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('discount', 'numeric', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('quantity', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('quoteId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('rfqItemId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('taxAmount', 'numeric', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('unitPrice', 'numeric', { notNull: true, codecRef: { codecId: 'pg/numeric@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Rfq',
        columns: [
          col('businessId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('expiresAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('requestedBy', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('rfqNumber', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('SUBMITTED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'RfqItem',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('productId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('quantity', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('rfqId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('sku', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('specification', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Business',
        constraint: 'Business_legalName_key',
        columns: ['legalName'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Business',
        constraint: 'Business_registrationNumber_key',
        columns: ['registrationNumber'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'BusinessMember',
        constraint: 'BusinessMember_businessId_userId_key',
        columns: ['businessId', 'userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Quote',
        constraint: 'Quote_quoteNumber_key',
        columns: ['quoteNumber'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'QuoteItem',
        constraint: 'QuoteItem_quoteId_rfqItemId_key',
        columns: ['quoteId', 'rfqItemId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Rfq',
        constraint: 'Rfq_rfqNumber_key',
        columns: ['rfqNumber'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Business',
        index: 'Business_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Business',
        index: 'Business_verificationStatus_idx_d9c050e0',
        columns: ['verificationStatus'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'BusinessMember',
        index: 'BusinessMember_businessId_idx_ae0ed511',
        columns: ['businessId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'BusinessMember',
        index: 'BusinessMember_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'BusinessMember',
        index: 'BusinessMember_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Quote',
        index: 'Quote_rfqId_idx_feb32f22',
        columns: ['rfqId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Quote',
        index: 'Quote_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'QuoteItem',
        index: 'QuoteItem_quoteId_idx_a7628ce5',
        columns: ['quoteId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'QuoteItem',
        index: 'QuoteItem_rfqItemId_idx_44db41a7',
        columns: ['rfqItemId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Rfq',
        index: 'Rfq_businessId_idx_ae0ed511',
        columns: ['businessId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Rfq',
        index: 'Rfq_requestedBy_idx_e2539833',
        columns: ['requestedBy'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Rfq',
        index: 'Rfq_status_idx_e98638ab',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RfqItem',
        index: 'RfqItem_productId_idx_5858600a',
        columns: ['productId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RfqItem',
        index: 'RfqItem_rfqId_idx_feb32f22',
        columns: ['rfqId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'BusinessMember',
        foreignKey: {
          name: 'BusinessMember_businessId_fkey',
          columns: ['businessId'],
          references: { schema: 'public', table: 'Business', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'BusinessMember',
        foreignKey: {
          name: 'BusinessMember_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Quote',
        foreignKey: {
          name: 'Quote_rfqId_fkey',
          columns: ['rfqId'],
          references: { schema: 'public', table: 'Rfq', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'QuoteItem',
        foreignKey: {
          name: 'QuoteItem_quoteId_fkey',
          columns: ['quoteId'],
          references: { schema: 'public', table: 'Quote', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Rfq',
        foreignKey: {
          name: 'Rfq_businessId_fkey',
          columns: ['businessId'],
          references: { schema: 'public', table: 'Business', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'RfqItem',
        foreignKey: {
          name: 'RfqItem_rfqId_fkey',
          columns: ['rfqId'],
          references: { schema: 'public', table: 'Rfq', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
