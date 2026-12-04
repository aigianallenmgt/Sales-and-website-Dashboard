// Minimal read-only HubSpot REST client with rate limiting and retries.
// Only GET requests and POST *search/read* endpoints are ever issued — the
// app never writes to HubSpot.

const BASE = "https://api.hubapi.com";

/** Private apps: 100 req / 10 s on Free/Starter, 190 on Pro/Enterprise. Stay safely below the lowest tier. */
const WINDOW_MS = 10_000;
const MAX_PER_WINDOW = 90;
const MAX_CONCURRENT = 6;
const MAX_RETRIES = 6;

export class HubSpotError extends Error {
  constructor(public status: number, message: string, public category?: string) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class HubSpotClient {
  private sent: number[] = [];
  private active = 0;
  private waiters: (() => void)[] = [];
  public requestCount = 0;

  constructor(private token: string) {}

  private async acquire() {
    // concurrency slot
    if (this.active >= MAX_CONCURRENT) await new Promise<void>((r) => this.waiters.push(r));
    this.active++;
    // sliding-window rate limit
    for (;;) {
      const now = Date.now();
      this.sent = this.sent.filter((t) => now - t < WINDOW_MS);
      if (this.sent.length < MAX_PER_WINDOW) break;
      await sleep(WINDOW_MS - (now - this.sent[0]) + 25);
    }
    this.sent.push(Date.now());
  }

  private release() {
    this.active--;
    this.waiters.shift()?.();
  }

  /** Read-only request. `body` is only allowed for documented read endpoints (search / batch read). */
  async request<T>(path: string, opts: { method?: "GET" | "POST"; body?: unknown } = {}): Promise<T> {
    const method = opts.method ?? "GET";
    if (method === "POST" && !/\/(search|batch\/read)$/.test(path.split("?")[0])) {
      throw new Error(`Refusing non-read POST to ${path}`);
    }
    for (let attempt = 0; ; attempt++) {
      await this.acquire();
      let res: Response;
      try {
        this.requestCount++;
        res = await fetch(BASE + path, {
          method,
          headers: {
            Authorization: `Bearer ${this.token}`,
            "Content-Type": "application/json",
          },
          body: opts.body ? JSON.stringify(opts.body) : undefined,
          cache: "no-store",
        });
      } catch (e) {
        this.release();
        if (attempt < MAX_RETRIES) {
          await sleep(500 * 2 ** attempt);
          continue;
        }
        throw e;
      }
      this.release();

      if (res.ok) return (await res.json()) as T;

      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < MAX_RETRIES) {
        const ra = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      let message = `${res.status} ${res.statusText}`;
      let category: string | undefined;
      try {
        const j = await res.json();
        message = j.message ?? message;
        category = j.category;
      } catch {
        /* ignore */
      }
      throw new HubSpotError(res.status, `HubSpot ${method} ${path.split("?")[0]}: ${message}`, category);
    }
  }
}
