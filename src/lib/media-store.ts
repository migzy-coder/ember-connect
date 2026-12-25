import { useEffect, useState } from "react";

const DB_NAME = "ember-media-v1";
const STORE_NAME = "media";
const memoryFallback = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export function isMediaRef(value?: string | null): value is string {
  return typeof value === "string" && value.startsWith("idb://");
}

export function mediaRefKey(ref: string): string {
  return ref.slice("idb://".length);
}

export async function putMedia(key: string, dataUrl: string): Promise<string> {
  memoryFallback.set(key, dataUrl);
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(dataUrl, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return `idb://${key}`;
}

export async function getMedia(refOrDataUrl?: string | null): Promise<string | null> {
  if (!refOrDataUrl) return null;
  if (!isMediaRef(refOrDataUrl)) return refOrDataUrl;
  const key = mediaRefKey(refOrDataUrl);
  const mem = memoryFallback.get(key);
  if (mem) return mem;
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const val = typeof req.result === "string" ? req.result : null;
        if (val) memoryFallback.set(key, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteMedia(refOrKey?: string | null): Promise<void> {
  if (!refOrKey) return;
  const key = isMediaRef(refOrKey) ? mediaRefKey(refOrKey) : refOrKey;
  memoryFallback.delete(key);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function useMediaUrl(refOrDataUrl?: string | null): string | undefined {
  const [resolved, setResolved] = useState<string | undefined>(() =>
    refOrDataUrl && !isMediaRef(refOrDataUrl) ? refOrDataUrl : undefined,
  );

  useEffect(() => {
    let cancelled = false;
    if (!refOrDataUrl) {
      setResolved(undefined);
      return;
    }
    if (!isMediaRef(refOrDataUrl)) {
      setResolved(refOrDataUrl);
      return;
    }
    void getMedia(refOrDataUrl).then((url) => {
      if (!cancelled) setResolved(url ?? undefined);
    });
    return () => {
      cancelled = true;
    };
  }, [refOrDataUrl]);

  return resolved;
}
