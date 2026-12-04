/** Key-value storage adapter. Web uses localStorage; Tauri/Capacitor can supply secure storage. */
export interface StorageAdapter {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export const localStorageAdapter: StorageAdapter = {
  get: (key) => (typeof window === "undefined" ? null : window.localStorage.getItem(key)),
  set: (key, value) => {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value);
  },
  remove: (key) => {
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
  },
};
