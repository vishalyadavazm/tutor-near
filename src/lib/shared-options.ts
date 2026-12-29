/** Share dropdown requests within a login, without sharing private data across users. */
export function createSharedOptions<T>(
  load: (key: string, signal: AbortSignal) => Promise<T>,
  session: () => string | null,
  ttl = 60_000,
) {
  type Entry = {
    controller: AbortController;
    promise: Promise<T>;
    pending: boolean;
    users: number;
    expires: number;
    value?: T;
    timer?: ReturnType<typeof setTimeout>;
  };
  const entries = new Map<string, Entry>();
  let identity: string | null = null;
  function invalidate() {
    for (const entry of entries.values()) {
      clearTimeout(entry.timer);
      entry.controller.abort();
    }
    entries.clear();
  }
  function get(key: string, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(signal.reason);
    const current = session();
    if (identity !== current) {
      invalidate();
      identity = current;
    }
    // Older sessions without a stable ID still work, but are never cached.
    if (!current) return load(key, signal ?? new AbortController().signal);
    for (const [cachedKey, cached] of entries) {
      if (!cached.pending && cached.expires <= Date.now()) entries.delete(cachedKey);
    }
    let entry = entries.get(key);
    if (entry && !entry.pending && entry.expires > Date.now())
      return Promise.resolve(entry.value!);
    if (!entry || !entry.pending) {
      const controller = new AbortController();
      const next: Entry = {
        controller, pending: true, users: 0, expires: 0,
        promise: undefined as unknown as Promise<T>,
      };
      next.promise = Promise.resolve()
        .then(() => {
          controller.signal.throwIfAborted();
          return load(key, controller.signal);
        })
        .then((value) => {
          controller.signal.throwIfAborted();
          if (entries.get(key) === next) {
            next.value = value;
            next.expires = Date.now() + ttl;
          }
          return value;
        })
        .catch((error) => {
          if (entries.get(key) === next) entries.delete(key);
          throw error;
        })
        .finally(() => {
          next.pending = false;
          clearTimeout(next.timer);
        });
      entries.set(key, next);
      entry = next;
    }
    const shared = entry;
    clearTimeout(shared.timer);
    shared.users++;
    return new Promise<T>((resolve, reject) => {
      let done = false;
      const finish = () => {
        if (done) return false;
        done = true;
        signal?.removeEventListener("abort", abort);
        shared.users--;
        if (shared.pending && shared.users === 0) {
          // Strict Mode's replacement mount can join before cancellation runs.
          shared.timer = setTimeout(() => {
            if (shared.pending && shared.users === 0) {
              shared.controller.abort();
              if (entries.get(key) === shared) entries.delete(key);
            }
          }, 0);
        }
        return true;
      };
      const abort = () => {
        if (finish()) reject(signal?.reason);
      };
      signal?.addEventListener("abort", abort, { once: true });
      shared.promise.then((value) => {
        if (!finish()) return;
        if (session() !== current)
          reject(new DOMException("The login session changed.", "AbortError"));
        else resolve(value);
      }, (error) => { if (finish()) reject(error); });
    });
  }
  return { get, invalidate };
}
