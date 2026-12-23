import { describe, expect, it } from 'vitest';
import type { Remote } from '../src/app/remote.ts';
import { Store, type Storage } from '../src/app/store.ts';
import type { Rec } from '../src/shared/types.ts';

function server() {
  const records = new Map<string, Rec>();
  let seq = 0;
  const state = { online: true };
  const remote: Remote = {
    async pull(since) { if (!state.online) throw new TypeError('fetch failed'); return [...records.values()].filter((r) => r.seq > since).map((r) => ({ ...r })); },
    async save(w) {
      if (!state.online) throw new TypeError('fetch failed');
      const current = records.get(w.id);
      if ((current?.version ?? 0) !== w.base) return { ok: false, record: { ...current! } };
      const record = { id: w.id, type: w.type, data: w.data, deleted: w.deleted, version: w.base + 1, seq: ++seq } as Rec;
      records.set(w.id, record);
      return { ok: true, record: { ...record } };
    },
  };
  return { remote, records, state };
}
const memory = (): Storage => { let v: string | null = null; return { load: () => v && JSON.parse(v), save: (s) => { v = JSON.stringify(s); } }; };
const settle = async (s: Store) => { await s.sync(); await s.sync(); };
const extra = (text: string) => ({ week: 'w', text, done: false });

describe('store', () => {
  it('shares changes between two devices', async () => {
    const { remote } = server();
    const a = new Store(remote, memory()), b = new Store(remote, memory());
    a.put('extra', 'x', extra('Coffee'));
    await settle(a); await settle(b);
    expect(b.list('extra')[0].text).toBe('Coffee');
    b.remove('x');
    await settle(b); await settle(a);
    expect(a.list('extra')).toEqual([]);
  });
  it('keeps edits made offline, including across a restart', async () => {
    const { remote, records, state } = server();
    const disk = memory();
    state.online = false;
    const a = new Store(remote, disk);
    a.put('extra', 'x', extra('one'));
    a.put('extra', 'x', extra('two'));
    await settle(a);
    expect(a.status).toBe('offline');
    state.online = true;
    const restarted = new Store(remote, disk);
    await settle(restarted);
    expect(records.get('x')!.data).toMatchObject({ text: 'two' });
    expect(restarted.pending).toBe(0);
  });
  it('lets the latest edit win for small items', async () => {
    const { remote, records } = server();
    const a = new Store(remote, memory()), b = new Store(remote, memory());
    a.put('extra', 'x', extra('start'));
    await settle(a); await settle(b);
    a.put('extra', 'x', extra('from a'));
    await settle(a);
    b.put('extra', 'x', extra('from b'));
    await settle(b);
    expect(records.get('x')!.data).toMatchObject({ text: 'from b' });
  });
  it('does not ask when both made the same change', async () => {
    const { remote } = server();
    const a = new Store(remote, memory()), b = new Store(remote, memory());
    const person = { name: 'A', daily: [1], weekly: 2 };
    a.put('person', 'p', person);
    await settle(a);
    b.put('person', 'p', { weekly: 2, daily: [1], name: 'A' });
    await settle(b);
    expect(b.state.conflicts).toEqual([]);
    expect(b.pending).toBe(0);
  });
  it('asks before overwriting a recipe', async () => {
    const { remote, records } = server();
    const a = new Store(remote, memory()), b = new Store(remote, memory());
    const recipe = (notes: string) => ({ title: 'R', notes } as any);
    a.put('recipe', 'r', recipe(''));
    await settle(a); await settle(b);
    const openedAt = b.version('r');
    a.put('recipe', 'r', recipe('less salt'));
    await settle(a); await settle(b);
    b.put('recipe', 'r', recipe('more lemon'), openedAt);
    await settle(b);
    expect(records.get('r')!.data).toMatchObject({ notes: 'less salt' });
    expect(b.state.conflicts).toHaveLength(1);
    b.resolve('r', 'mine');
    await settle(b);
    expect(records.get('r')!.data).toMatchObject({ notes: 'more lemon' });
  });
});
