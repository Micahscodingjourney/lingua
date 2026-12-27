/** Sends progress to the server now and then, and when the learner leaves. Nothing is lost while offline. */
import type { Moment, SaveBody } from "./client";

const MAX_MOMENTS = 200;
/** Wait this long after a word moves, to send several things together. */
const DELAY_MS = 25_000;

export interface SaverOptions {
  send: (body: SaveBody, keepalive: boolean) => Promise<{ saved: boolean; xp: number }>;
  onXp?: (xp: number) => void;
  delayMs?: number;
}

export class Saver {
  private moments: Moment[] = [];
  private patch: Omit<SaveBody, "moments"> = {};
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sending: Promise<void> | null = null;

  constructor(private options: SaverOptions) {}

  note(moment: Moment) {
    this.moments.push(moment);
    this.soon();
  }
  /** Goes along with whatever is sent next. */
  mark(patch: Omit<SaveBody, "moments">) {
    Object.assign(this.patch, patch);
    this.soon();
  }
  private soon() {
    this.timer ??= setTimeout(() => void this.flush(), this.options.delayMs ?? DELAY_MS);
  }

  /** Send what is waiting. `leaving` keeps the request alive after the page is gone. */
  async flush(leaving = false): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.sending && !leaving) await this.sending;
    if (!this.moments.length && !Object.keys(this.patch).length) return;
    const moments = this.moments.splice(0, MAX_MOMENTS);
    const patch = this.patch;
    this.patch = {};
    const sending = this.options.send({ ...patch, ...(moments.length ? { moments } : {}) }, leaving).then(
      ({ xp }) => {
        if (xp > 0) this.options.onXp?.(xp);
      },
      () => {
        // Keep it for the next try. Anything newer wins.
        this.moments.unshift(...moments);
        this.patch = { ...patch, ...this.patch };
      },
    );
    this.sending = sending;
    await sending;
    if (this.sending === sending) this.sending = null;
  }

  dispose() {
    clearTimeout(this.timer);
  }
}
