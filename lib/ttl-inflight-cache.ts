type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

export type CachedResult<T> = {
  value: T;
  cached: boolean;
};

/**
 * Small bounded cache with normalized keys and in-flight request coalescing.
 * It deliberately has no background refresh or automatic retry behavior.
 */
export class TtlInflightCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(
    maxEntries: number,
    now: () => number = Date.now,
  ) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new Error("cache maxEntries 必须是正整数。");
    }
    this.maxEntries = maxEntries;
    this.now = now;
  }

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;

    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }

    // Refresh insertion order to make Map eviction deterministic LRU.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number) {
    this.entries.delete(key);
    this.entries.set(key, {
      value,
      expiresAt: this.now() + ttlMs,
    });

    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }

  delete(key: string) {
    this.entries.delete(key);
  }

  async getOrLoad(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<CachedResult<T>> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return { value: cached, cached: true };
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return { value: await pending, cached: true };
    }

    const request = loader()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, request);
    return { value: await request, cached: false };
  }

  clear() {
    this.entries.clear();
    this.inFlight.clear();
  }

  get size() {
    return this.entries.size;
  }
}
