#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4912275aff19ec77128caf00380e8a466861eb7ffa7b304cb04712cb8d1adda6/contract';
import endContract from '../../snapshots/4912275aff19ec77128caf00380e8a466861eb7ffa7b304cb04712cb8d1adda6/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/de0326a8209b6a1a2663b6c532079b8e86f21dae6728979fa9cb63826a867b5e/contract';
import startContract from '../../snapshots/de0326a8209b6a1a2663b6c532079b8e86f21dae6728979fa9cb63826a867b5e/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropTable({ schema: 'public', table: 'Post' }),
      this.dropTable({ schema: 'public', table: 'User' }),
      this.createTable({
        schema: 'public',
        table: 'Ball',
        columns: [
          col('batter', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('bowler', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('commentary', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('extraRuns', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('innings', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('legal', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('matchId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('over', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('runs', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('seq', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('wicket', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'ChatMessage',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('fanId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('matchId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('text', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Fan',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', {
            notNull: true,
            default: lit('FAN'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('Fan_role_check_5367b5d9', sql`"role" IN ('FAN', 'ADMIN')`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Match',
        columns: [
          col('awayTeam', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('format', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('homeTeam', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('SCHEDULED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('venue', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Match_status_check_dc1347d0',
            sql`"status" IN ('SCHEDULED', 'LIVE', 'COMPLETED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Prediction',
        columns: [
          col('bucket', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('fanId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('innings', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('matchId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('over', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('points', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('scored', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Prediction_bucket_check_f1aac75b',
            sql`"bucket" IN ('ZERO_TO_FIVE', 'SIX_TO_TEN', 'ELEVEN_PLUS')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Ball',
        constraint: 'Ball_matchId_seq_key',
        columns: ['matchId', 'seq'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Fan',
        constraint: 'Fan_email_key',
        columns: ['email'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Prediction',
        constraint: 'Prediction_matchId_fanId_innings_over_key',
        columns: ['matchId', 'fanId', 'innings', 'over'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Ball',
        index: 'Ball_matchId_idx_4caf5ecc',
        columns: ['matchId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ChatMessage',
        index: 'ChatMessage_fanId_idx_5f7adf74',
        columns: ['fanId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ChatMessage',
        index: 'ChatMessage_matchId_idx_4caf5ecc',
        columns: ['matchId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Prediction',
        index: 'Prediction_fanId_idx_5f7adf74',
        columns: ['fanId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Prediction',
        index: 'Prediction_matchId_idx_4caf5ecc',
        columns: ['matchId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Ball',
        foreignKey: {
          name: 'Ball_matchId_fkey',
          columns: ['matchId'],
          references: { schema: 'public', table: 'Match', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ChatMessage',
        foreignKey: {
          name: 'ChatMessage_fanId_fkey',
          columns: ['fanId'],
          references: { schema: 'public', table: 'Fan', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ChatMessage',
        foreignKey: {
          name: 'ChatMessage_matchId_fkey',
          columns: ['matchId'],
          references: { schema: 'public', table: 'Match', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Prediction',
        foreignKey: {
          name: 'Prediction_fanId_fkey',
          columns: ['fanId'],
          references: { schema: 'public', table: 'Fan', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Prediction',
        foreignKey: {
          name: 'Prediction_matchId_fkey',
          columns: ['matchId'],
          references: { schema: 'public', table: 'Match', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
