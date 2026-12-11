export type StorageKind = "local" | "session";

export class StorageManager {
  private readonly prefix: string;
  private readonly storage: Storage | null;

  constructor(prefix = "eap:", kind: StorageKind = "local") {
    this.prefix = prefix;
    if (typeof window === "undefined") {
      this.storage = null;
    } else {
      try {
        this.storage = kind === "session" ? window.sessionStorage : window.localStorage;
      } catch {
        this.storage = null;
      }
    }
  }

  private key(name: string): string {
    return `${this.prefix}${name}`;
  }

  getItem<T>(name: string, fallback: T): T {
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(this.key(name));
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  setItem<T>(name: string, value: T): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.key(name), JSON.stringify(value));
    } catch {
      /* ignore quota or restricted storage errors */
    }
  }

  removeItem(name: string): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(this.key(name));
    } catch {
      /* ignore */
    }
  }
}

export function createStorage(prefix = "eap:", kind: StorageKind = "local"): StorageManager {
  return new StorageManager(prefix, kind);
}
