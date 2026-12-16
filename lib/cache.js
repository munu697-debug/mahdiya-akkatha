const globalStore = globalThis.__mahdiyaaCache || new Map();
const globalInflight = globalThis.__mahdiyaaInflight || new Map();

if (!globalThis.__mahdiyaaCache) {
  globalThis.__mahdiyaaCache = globalStore;
}
if (!globalThis.__mahdiyaaInflight) {
  globalThis.__mahdiyaaInflight = globalInflight;
}

const DEFAULT_TTL_MS = 60_000;
const DEFAULT_STALE_MS = 10 * 60_000;

function startRefresh(key, loader, ttlMs, staleMs) {
  if (globalInflight.has(key)) {
    return globalInflight.get(key);
  }

  const promise = Promise.resolve()
    .then(loader)
    .then((value) => {
      if (globalInflight.get(key) === promise) {
        const now = Date.now();
        globalStore.set(key, {
          value,
          expiresAt: now + ttlMs,
          staleUntil: now + ttlMs + staleMs,
        });
      }
      return value;
    })
    .finally(() => {
      if (globalInflight.get(key) === promise) globalInflight.delete(key);
    });

  globalInflight.set(key, promise);
  return promise;
}

export async function cachedFetch(key, loader, ttlMs = DEFAULT_TTL_MS, staleMs = DEFAULT_STALE_MS) {
  const now = Date.now();
  const entry = globalStore.get(key);
  if (entry) {
    if (entry.expiresAt > now) {
      return entry.value;
    }
    if (entry.staleUntil > now) {
      // Return stale data immediately and revalidate in the background.
      void startRefresh(key, loader, ttlMs, staleMs).catch(() => {});
      return entry.value;
    }
  }

  return startRefresh(key, loader, ttlMs, staleMs);
}

export function invalidateCache(key) {
  globalStore.delete(key);
  globalInflight.delete(key);
}
