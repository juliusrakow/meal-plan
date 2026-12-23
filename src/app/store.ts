// Local-first store: the whole dataset lives on the device, edits queue in an outbox, sync runs behind.
import type { Item, Rec, RecordType, TypeMap } from '../shared/types.ts';
import type { Remote, Write } from './remote.ts';

export interface Conflict { mine: Write; theirs: Rec }
export interface Saved { records: Record<string, Rec>; outbox: Record<string, Write>; conflicts: Conflict[]; seq: number }
export interface Storage { load(): Saved | null; save(s: Saved): void }

// Long text written by a person is never overwritten silently.
const ASK: RecordType[] = ['recipe', 'person'];
// The database may return keys in another order.
const same = (a: unknown, b: unknown): boolean =>
  a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([k, v]) => same(v, (b as Record<string, unknown>)[k])));

const empty = (): Saved => ({ records: {}, outbox: {}, conflicts: [], seq: 0 });

export class Store {
  state: Saved;
  status: 'idle' | 'offline' | 'error' = 'idle';
  error = '';
  synced = false; // true once the server has answered
  private listeners = new Set<() => void>();
  private revision = 0;
  private running: Promise<void> | null = null;
  private remote: Remote;
  private storage: Storage;

  constructor(remote: Remote, storage: Storage) {
    this.remote = remote;
    this.storage = storage;
    this.state = storage.load() ?? empty();
  }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = () => this.revision;
  private changed(persist = true) {
    this.revision++;
    if (persist) {
      try { this.storage.save(this.state); }
      catch { this.status = 'error'; this.error = 'This device is out of storage space'; }
    }
    this.listeners.forEach((fn) => fn());
  }

  list<T extends RecordType>(type: T): Item<T>[] {
    return Object.values(this.state.records)
      .filter((r) => r.type === type && !r.deleted)
      .map((r) => ({ ...(r.data as TypeMap[T]), id: r.id }));
  }
  get<T extends RecordType>(type: T, id: string): Item<T> | undefined {
    const r = this.state.records[id];
    return r && r.type === type && !r.deleted ? { ...(r.data as TypeMap[T]), id } : undefined;
  }
  version = (id: string) => this.state.records[id]?.version ?? 0;
  get pending() { return Object.keys(this.state.outbox).length; }

  /** `base` is the version an editor started from; by default, the one on screen now. */
  put<T extends RecordType>(type: T, id: string, data: TypeMap[T] & { id?: string }, base?: number, deleted = false) {
    const { id: _omit, ...clean } = data;
    const current = this.state.records[id];
    const queued = this.state.outbox[id];
    this.state.outbox[id] = { id, type, data: clean, deleted, base: queued?.base ?? base ?? current?.version ?? 0 };
    this.state.records[id] = { id, type, data: clean as TypeMap[T], deleted, version: current?.version ?? 0, seq: current?.seq ?? 0 };
    this.changed();
    void this.sync();
  }
  remove(id: string) {
    const r = this.state.records[id];
    if (r) this.put(r.type, id, r.data, undefined, true);
  }

  resolve(id: string, keep: 'mine' | 'theirs') {
    const c = this.state.conflicts.find((x) => x.mine.id === id);
    if (!c) return;
    this.state.conflicts = this.state.conflicts.filter((x) => x !== c);
    if (keep === 'mine') this.put(c.mine.type, id, c.mine.data as TypeMap[RecordType], c.theirs.version, c.mine.deleted);
    else this.changed();
  }

  sync(): Promise<void> {
    this.running ??= this.run().finally(() => { this.running = null; });
    return this.running;
  }

  private async run() {
    try {
      await this.push();
      // Look back a little: two writes can commit out of order. Re-reading is harmless.
      const incoming = await this.remote.pull(Math.max(0, this.state.seq - 50));
      let dirty = false;
      for (const r of incoming) {
        this.state.seq = Math.max(this.state.seq, Number(r.seq));
        if (this.state.outbox[r.id] || this.state.records[r.id]?.version >= r.version) continue;
        this.state.records[r.id] = r;
        dirty = true;
      }
      const notify = dirty || !this.synced || this.status !== 'idle';
      this.synced = true;
      this.status = 'idle';
      if (notify) this.changed();
      if (this.pending) await this.push();
    } catch (e) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      const status = offline || e instanceof TypeError || /fetch|network/i.test(String((e as Error)?.message)) ? 'offline' : 'error';
      if (status !== this.status) {
        this.status = status;
        this.error = (e as Error)?.message ?? String(e);
        this.changed(false);
      }
    }
  }

  private async push() {
    for (const id of Object.keys(this.state.outbox)) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const sent = this.state.outbox[id];
        if (!sent) break;
        const { ok, record } = await this.remote.save(sent);
        const now = this.state.outbox[id];
        if (ok) {
          if (now === sent) { delete this.state.outbox[id]; this.state.records[id] = record; }
          else { now.base = record.version; this.state.records[id].version = record.version; } // edited meanwhile
          this.changed();
          if (now === sent) break;
        } else if (record && record.deleted === now.deleted && same(record.data, now.data)) {
          delete this.state.outbox[id]; // both made the same change
          this.state.records[id] = record;
          this.changed();
          break;
        } else if (ASK.includes(sent.type) && record) {
          delete this.state.outbox[id];
          this.state.conflicts = [...this.state.conflicts.filter((c) => c.mine.id !== id), { mine: now, theirs: record }];
          this.state.records[id] = record;
          this.changed();
          break;
        } else {
          now.base = record?.version ?? 0; // latest edit wins for small items
        }
      }
    }
  }
}

export const localStorageFor = (key: string): Storage => ({
  load: () => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } },
  save: (s) => localStorage.setItem(key, JSON.stringify(s)),
});
