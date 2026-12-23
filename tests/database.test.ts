// Runs the real migration in an embedded Postgres, with a small stand-in for Supabase's auth schema.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
let db: PGlite;

async function as(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('test.uid', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try { return await db.query<any>(sql, params); } finally { await db.exec('reset role'); }
}
const save = async (user: string | null, id: string, base: number, data = {}) =>
  (await as(user, 'select public.save_record($1, $2, $3, $4, false) as r', [id, 'meal', JSON.stringify(data), base])).rows[0].r;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}');
  `);
  await db.exec(readFileSync('supabase/migrations/0001_init.sql', 'utf8'));
  await db.exec(`insert into public.members values ('${A}'), ('${B}')`);
}, 60_000);

describe('database rules', () => {
  it('lets both members write and read', async () => {
    expect((await save(A, 'm1', 0, { x: 1 })).ok).toBe(true);
    expect((await as(B, 'select * from public.records')).rows).toHaveLength(1);
  });
  it('rejects a stale write and returns the current record', async () => {
    expect((await save(B, 'm1', 1, { x: 2 })).record.version).toBe(2);
    const stale = await save(A, 'm1', 1, { x: 3 });
    expect(stale.ok).toBe(false);
    expect(stale.record.data).toEqual({ x: 2 });
    expect((await save(A, 'm1', 0)).ok).toBe(false);
  });
  it('advances the sync counter on every change', async () => {
    const before = (await as(A, `select seq from public.records where id = 'm1'`)).rows[0].seq;
    const after = (await save(A, 'm1', 2)).record.seq;
    expect(Number(after)).toBeGreaterThan(Number(before));
  });
  it('shuts out other signed-in users', async () => {
    expect((await as(C, 'select * from public.records')).rows).toHaveLength(0);
    await expect(save(C, 'm2', 0)).rejects.toThrow(/not a member/);
    await expect(as(C, `insert into public.records (id, type, data) values ('z','meal','{}')`)).rejects.toThrow(/row-level security/);
    expect((await as(C, `update public.records set deleted = true`)).affectedRows).toBe(0);
  });
  it('shuts out visitors, deletion and self-enrolment', async () => {
    await expect(as(null, 'select * from public.records')).rejects.toThrow(/permission denied/);
    await expect(save(null, 'm3', 0)).rejects.toThrow(/permission denied/);
    await expect(as(A, 'delete from public.records')).rejects.toThrow(/permission denied/);
    await expect(as(C, `insert into public.members values ('${C}')`)).rejects.toThrow(/permission denied/);
    await expect(db.exec(`insert into public.members values ('${C}')`)).rejects.toThrow(/two people/);
  });
});
