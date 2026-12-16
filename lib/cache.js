const globalStore = globalThis.__mahdiyaaCache || new Map();
const globalInflight = globalThis.__mahdiyaaInflight || new Map();

if (!globalThis.__mahdiyaaCache) {
  globalThis.__mahdiyaaCache = globalStore;
}
if (!globalThis.__mahdiyaaInflight) {
  globalThis.__mahdiyaaInflight = globalInflight;
}

const DEFAULT_TTL_MS = 30_000;

export async function cachedFetch(key, loader, ttlMs = DEFAULT_TTL_MS) {
  const now = Date.now();
  const entry = globalStore.get(key);
  if (entry && entry.expiresAt > now) {
    return entry.value;
  }

  if (globalInflight.has(key)) {
    return globalInflight.get(key);
  }

  const promise = Promise.resolve()
    .then(loader)
    .then((value) => {
      if (globalInflight.get(key) === promise) {
        globalStore.set(key, { value, expiresAt: Date.now() + ttlMs });
      }
      return value;
    })
    .finally(() => {
      if (globalInflight.get(key) === promise) globalInflight.delete(key);
    });

  globalInflight.set(key, promise);
  return promise;
}

export function invalidateCache(key) {
  globalStore.delete(key);
  globalInflight.delete(key);
}
