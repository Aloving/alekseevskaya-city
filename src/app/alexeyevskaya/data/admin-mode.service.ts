import { Injectable, computed, signal } from '@angular/core';
import { MediaGalleryItem } from './archetype-threads.types';

export interface AdminEntityOverride {
  readonly scheduleText?: string;
  readonly description?: string;
  readonly tips?: string;
  readonly extraPhotos?: readonly MediaGalleryItem[];
  readonly removedPhotoIds?: readonly string[];
  readonly updatedAt: string;
}

export type AdminOverridesMap = Readonly<Record<string, AdminEntityOverride>>;

const ADMIN_SESSION_KEY = 'alex_city_admin_session_v1';
const ADMIN_OVERRIDES_KEY = 'alex_city_admin_overrides_v1';
const ADMIN_HIDDEN_BUS_KEY = 'alex_city_admin_hidden_bus_v1';
const ADMIN_HIDDEN_COMMENTS_KEY = 'alex_city_admin_hidden_comments_v1';

/** Default admin PIN for local/beta staging (can be changed before public launch). */
const ADMIN_PASSCODES = new Set(['2026', 'alex', 'admin', 'lemon']);

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function detectInitialAdmin(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1') {
      window.localStorage.setItem(ADMIN_SESSION_KEY, 'true');
      return true;
    }
    return window.localStorage.getItem(ADMIN_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Public-safe vs Admin Mode state & local content override store.
 * - Public mode (default): strictly read-only — visitors cannot post to the Signal Bus,
 *   add comments, or alter descriptions/hours/galleries.
 * - Admin mode: unlocks Signal Bus publishing/deletion, mock community comments,
 *   and inline editing of schedules, descriptions, footnotes/tips, and photo galleries.
 */
@Injectable({ providedIn: 'root' })
export class AdminModeService {
  readonly isAdmin = signal<boolean>(detectInitialAdmin());
  readonly loginModalOpen = signal<boolean>(false);
  readonly loginError = signal<string | null>(null);

  readonly overrides = signal<AdminOverridesMap>(readStorage<AdminOverridesMap>(ADMIN_OVERRIDES_KEY, {}));
  readonly hiddenBusIds = signal<readonly string[]>(readStorage<string[]>(ADMIN_HIDDEN_BUS_KEY, []));
  readonly hiddenCommentIds = signal<readonly string[]>(readStorage<string[]>(ADMIN_HIDDEN_COMMENTS_KEY, []));

  readonly overrideCount = computed(() => Object.keys(this.overrides()).length);

  openLoginModal(): void {
    this.loginError.set(null);
    this.loginModalOpen.set(true);
  }

  closeLoginModal(): void {
    this.loginError.set(null);
    this.loginModalOpen.set(false);
  }

  login(passcode: string): boolean {
    const clean = passcode.trim().toLowerCase();
    if (!ADMIN_PASSCODES.has(clean)) {
      this.loginError.set('Неверный код доступа (для демо: 2026)');
      return false;
    }
    this.isAdmin.set(true);
    this.loginError.set(null);
    this.loginModalOpen.set(false);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(ADMIN_SESSION_KEY, 'true');
      } catch {
        // Ignore storage errors
      }
    }
    return true;
  }

  logout(): void {
    this.isAdmin.set(false);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(ADMIN_SESSION_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }

  getOverride(entityKey: string): AdminEntityOverride | null {
    return this.overrides()[entityKey] ?? null;
  }

  saveOverride(
    entityKey: string,
    patch: {
      scheduleText?: string;
      description?: string;
      tips?: string;
      extraPhotos?: readonly MediaGalleryItem[];
      removedPhotoIds?: readonly string[];
    },
  ): void {
    if (!this.isAdmin()) return;
    this.overrides.update((prev) => {
      const existing = prev[entityKey];
      const nextEntry: AdminEntityOverride = {
        scheduleText: patch.scheduleText !== undefined ? patch.scheduleText : existing?.scheduleText,
        description: patch.description !== undefined ? patch.description : existing?.description,
        tips: patch.tips !== undefined ? patch.tips : existing?.tips,
        extraPhotos: patch.extraPhotos !== undefined ? patch.extraPhotos : existing?.extraPhotos,
        removedPhotoIds: patch.removedPhotoIds !== undefined ? patch.removedPhotoIds : existing?.removedPhotoIds,
        updatedAt: new Date().toISOString(),
      };
      const next = { ...prev, [entityKey]: nextEntry };
      writeStorage(ADMIN_OVERRIDES_KEY, next);
      return next;
    });
  }

  clearOverride(entityKey: string): void {
    if (!this.isAdmin()) return;
    this.overrides.update((prev) => {
      const next = { ...prev };
      delete next[entityKey];
      writeStorage(ADMIN_OVERRIDES_KEY, next);
      return next;
    });
  }

  hideBusItem(id: string): void {
    if (!this.isAdmin()) return;
    this.hiddenBusIds.update((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      writeStorage(ADMIN_HIDDEN_BUS_KEY, next);
      return next;
    });
  }

  restoreAllBusItems(): void {
    if (!this.isAdmin()) return;
    this.hiddenBusIds.set([]);
    writeStorage(ADMIN_HIDDEN_BUS_KEY, []);
  }

  hideComment(id: string): void {
    if (!this.isAdmin()) return;
    this.hiddenCommentIds.update((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      writeStorage(ADMIN_HIDDEN_COMMENTS_KEY, next);
      return next;
    });
  }

  exportOverridesJson(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        overrides: this.overrides(),
        hiddenBusIds: this.hiddenBusIds(),
        hiddenCommentIds: this.hiddenCommentIds(),
      },
      null,
      2,
    );
  }
}
