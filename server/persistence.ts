import fs from 'node:fs';
import path from 'node:path';

/**
 * Atomic JSON file-backed snapshot store for server.ts.
 * Survives Node.js restarts/reloads without requiring an external database.
 * Gracefully falls back to in-memory only if the filesystem is read-only.
 */
export interface ServerSnapshotData {
  version: number;
  savedAt: number;
  users: Array<[string, unknown]>;
  sessions: Array<[string, unknown]>;
  progress: Array<[string, unknown]>;
  dzikir: Array<[string, Array<[string, unknown]>]>;
  submissions: Array<[string, unknown]>;
  socialLikes: Array<[string, string[]]>;
  socialShares: Array<[string, number]>;
  socialComments: Array<[string, unknown]>;
  commentLikes: Array<[string, string[]]>;
  commentReports: Array<[string, unknown]>;
  profileReports: Array<[string, unknown]>;
  userBlocks: Array<[string, Array<[string, number]>]>;
  friendships: Array<[string, unknown]>;
  profilePosts: Array<[string, unknown]>;
  profilePhotos: Array<[string, unknown]>;
  directMessages: Array<[string, unknown[]]>;
  conversationAutoDelete: Array<[string, string]>;
  notifications: Array<[string, unknown[]]>;
  userModeration: Array<[string, unknown]>;
  userNameChanges: Array<[string, unknown[]]>;
  appSettings: Array<[string, unknown]>;
  globalStats: { totalDzikir: number; totalMurotalSeconds: number };
}

export class ServerPersistence {
  private readonly filePath: string;
  private timer: NodeJS.Timeout | null = null;
  private disabled = false;
  private readonly getSnapshot: () => ServerSnapshotData;

  constructor(dataDir: string, getSnapshot: () => ServerSnapshotData) {
    this.filePath = path.join(path.resolve(dataDir), 'store.json');
    this.getSnapshot = getSnapshot;
  }

  load(): ServerSnapshotData | null {
    try {
      if (!fs.existsSync(this.filePath)) return null;
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      if (!raw.trim()) return null;
      const parsed = JSON.parse(raw) as ServerSnapshotData;
      if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return null;
      return parsed;
    } catch (err) {
      console.warn('[Persistence] Could not load snapshot, starting fresh:', err);
      return null;
    }
  }

  scheduleSave(delayMs = 500): void {
    if (this.disabled || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flushNow();
    }, delayMs);
    this.timer.unref?.();
  }

  flushNow(): void {
    if (this.disabled) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.filePath}.tmp`;
      const payload = JSON.stringify(this.getSnapshot());
      fs.writeFileSync(tmpPath, payload, { encoding: 'utf-8', mode: 0o600 });
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.warn('[Persistence] Disabled after write error:', err);
      this.disabled = true;
    }
  }
}
