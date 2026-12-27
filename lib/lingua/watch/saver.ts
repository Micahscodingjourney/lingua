/**
 * Sends progress to the server now and then, and when the learner leaves.
 * What hasn't been confirmed stays on this device, so neither a lost
 * connection nor a closed page loses a word, a place or a correction.
 */
import { newId } from "@/lib/newId";
import { saveVideo, WatchError, type Batch, type Moment, type SaveBody } from "./client";
import { getUnsent, putUnsent, unsentIds } from "./memory";

/** The server takes this many moments in a batch, and this many batches at a time. */
export const MAX_MOMENTS = 40;
export const MAX_BATCHES = 5;
/** Wait this long after a word moves, to send several things together. */
const DELAY_MS = 25_000;
/** A request that outlives its page may only be small: 64 KB for all of them, says the browser. */
const MAX_LEAVING_FIXES = 8000;

/** Values where the newest is all that counts. */
export type Patch = Omit<SaveBody, "batches">;

export interface Unsent {
  patch: Patch;
  batches: Batch[];
}

export interface SaverOptions {
  send: (body: SaveBody, keepalive: boolean) => Promise<{ saved: boolean; xp: number }>;
  /** What an earlier visit couldn't send. */
  kept?: Unsent | null;
  /** Remember what is still unsent. */
  keep?: (unsent: Unsent | null) => void;
  onXp?: (xp: number) => void;
  delayMs?: number;
}

/** What can go along when the page may be gone before the answer comes. */
function light(patch: Patch): Patch {
  const small = { ...patch };
  delete small.script;
  if (JSON.stringify(patch.fixes ?? []).length > MAX_LEAVING_FIXES) delete small.fixes;
  return small;
}

export class Saver {
  private patch: Patch;
  private batches: Batch[];
  /** The batch that still takes moments. Once sent, a batch never changes, or its id would lie. */
  private open: Batch | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sending: Promise<void> | null = null;
  private over = false;

  constructor(private options: SaverOptions) {
    this.patch = { ...options.kept?.patch };
    this.batches = [...(options.kept?.batches ?? [])];
  }

  /** The server doesn't know this device's newest value yet. */
  waiting = (what: keyof Patch) => this.patch[what] !== undefined;
  value = <K extends keyof Patch>(what: K): Patch[K] => this.patch[what];

  note(moment: Moment) {
    if (!this.open || this.open.moments.length >= MAX_MOMENTS) this.batches.push((this.open = { id: newId(), moments: [] }));
    this.open.moments.push(moment);
    this.changed();
  }
  /** Goes along with whatever is sent next. */
  mark(patch: Patch) {
    Object.assign(this.patch, patch);
    this.changed();
  }
  private changed() {
    this.keep();
    this.soon();
  }
  private keep() {
    this.options.keep?.(this.empty ? null : { patch: this.patch, batches: this.batches });
  }
  get empty() {
    return !this.batches.length && !Object.keys(this.patch).length;
  }
  private soon() {
    if (!this.over) this.timer ??= setTimeout(() => void this.flush(), this.options.delayMs ?? DELAY_MS);
  }

  /** Send what is waiting. `leaving` keeps the request alive after the page is gone. */
  async flush(leaving = false): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    while (this.sending && !leaving) await this.sending;
    this.open = null;
    const patch = leaving ? light(this.patch) : { ...this.patch };
    const batches = this.batches.slice(0, MAX_BATCHES);
    if (!batches.length && !Object.keys(patch).length) return;

    const done = () => {
      this.batches = this.batches.filter((b) => !batches.includes(b));
      for (const what of Object.keys(patch) as (keyof Patch)[]) if (this.patch[what] === patch[what]) delete this.patch[what];
      this.keep();
    };
    const sending = this.options.send({ ...patch, ...(batches.length ? { batches } : {}) }, leaving).then(
      ({ xp }) => {
        done();
        if (xp > 0) this.options.onXp?.(xp);
      },
      (e: unknown) => {
        // What the server can't read now, it never will. Don't let it hold up the rest.
        if (e instanceof WatchError && e.status === 400) done();
      },
    );
    this.sending = sending;
    await sending;
    if (this.sending === sending) this.sending = null;
    if (!this.empty) this.soon();
  }

  dispose() {
    this.over = true;
    clearTimeout(this.timer);
  }
}

/** Films that were left without a connection may still have something to tell. */
export async function sendLeftovers(send = saveVideo): Promise<void> {
  await Promise.all(
    unsentIds().map(async (id) => {
      let arrived = false;
      const saver = new Saver({
        send: async (body) => {
          const answer = await send(id, body);
          arrived = true;
          return answer;
        },
        kept: getUnsent(id),
        keep: (unsent) => putUnsent(id, unsent),
      });
      do {
        arrived = false;
        await saver.flush();
      } while (arrived && !saver.empty);
      saver.dispose();
    }),
  );
}
