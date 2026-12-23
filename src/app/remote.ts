import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Rec, RecordType } from '../shared/types.ts';

export interface Write { id: string; type: RecordType; data: unknown; base: number; deleted: boolean }
export interface Remote {
  pull(since: number): Promise<Rec[]>;
  save(w: Write): Promise<{ ok: boolean; record: Rec }>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Demo mode keeps everything in this browser. It exists for trying the app and for tests. */
export const DEMO = import.meta.env.VITE_DEMO === '1';
export const CONFIGURED = DEMO || !!(url && key);
export const supabase: SupabaseClient | null = !DEMO && url && key
  // A request that never answers must not stall syncing for good.
  ? createClient(url, key, { global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(15_000) }) } })
  : null;

export const supabaseRemote = (client: SupabaseClient): Remote => ({
  async pull(since) {
    const all: Rec[] = [];
    for (;;) {
      const { data, error } = await client.from('records').select('id,type,data,version,deleted,seq')
        .gt('seq', since).order('seq').limit(500);
      if (error) throw error;
      all.push(...(data as Rec[]));
      if (data.length < 500) return all;
      since = data[data.length - 1].seq;
    }
  },
  async save(w) {
    const { data, error } = await client.rpc('save_record', { p_id: w.id, p_type: w.type, p_data: w.data, p_base: w.base, p_deleted: w.deleted });
    if (error) throw error;
    return data;
  },
});

export const demoRemote = (): Remote => {
  const KEY = 'demo-server';
  const read = (): { seq: number; records: Record<string, Rec> } => JSON.parse(localStorage.getItem(KEY) ?? '{"seq":0,"records":{}}');
  return {
    async pull(since) {
      return Object.values(read().records).filter((r) => r.seq > since);
    },
    async save(w) {
      const db = read();
      const current = db.records[w.id];
      if ((current?.version ?? 0) !== w.base) return { ok: false, record: current };
      const record = { id: w.id, type: w.type, data: w.data, deleted: w.deleted, version: w.base + 1, seq: ++db.seq } as Rec;
      db.records[w.id] = record;
      localStorage.setItem(KEY, JSON.stringify(db));
      return { ok: true, record };
    },
  };
};
