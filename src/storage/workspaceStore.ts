import type { WorkspaceRecord } from '../types/taskforge';

/**
 * Storage abstraction so browser localStorage can be replaced with a server
 * database (e.g. Postgres or Firestore) without changing UI components.
 */
export interface WorkspaceStore {
  listWorkspaces(): WorkspaceRecord[];
  getWorkspace(id: string): WorkspaceRecord | null;
  saveWorkspace(record: WorkspaceRecord): void;
  deleteWorkspace(id: string): void;
  clearAll(): void;
}

const STORAGE_KEY = 'taskforge_ai_workspaces_v1';
const MAX_STORED_WORKSPACES = 8;

class LocalStorageWorkspaceStore implements WorkspaceStore {
  private readAll(): WorkspaceRecord[] {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is WorkspaceRecord =>
          Boolean(item && typeof item === 'object' && 'id' in item && 'repository' in item)
      );
    } catch {
      return [];
    }
  }

  private writeAll(records: WorkspaceRecord[]): void {
    const sorted = [...records]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, MAX_STORED_WORKSPACES);

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
    } catch {
      // If quota is exceeded, trim oldest entries first while preserving active workspace
      for (let keep = sorted.length - 1; keep >= 1; keep--) {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted.slice(0, keep)));
          return;
        } catch {
          // continue trimming
        }
      }
      // Last resort: keep latest workspace without raw fileContext blobs
      if (sorted.length > 0) {
        const compact: WorkspaceRecord = {
          ...sorted[0],
          fileContext: sorted[0].fileContext.slice(0, 12),
        };
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify([compact]));
        } catch {
          // Ignore if browser blocks localStorage completely
        }
      }
    }
  }

  listWorkspaces(): WorkspaceRecord[] {
    return this.readAll().sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  getWorkspace(id: string): WorkspaceRecord | null {
    return this.readAll().find((w) => w.id === id) ?? null;
  }

  saveWorkspace(record: WorkspaceRecord): void {
    const existing = this.readAll().filter((w) => w.id !== record.id);
    this.writeAll([record, ...existing]);
  }

  deleteWorkspace(id: string): void {
    const remaining = this.readAll().filter((w) => w.id !== id);
    this.writeAll(remaining);
  }

  clearAll(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access failures
    }
  }
}

export const workspaceStore: WorkspaceStore = new LocalStorageWorkspaceStore();
