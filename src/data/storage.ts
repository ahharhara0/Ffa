import { sanitizeLoadedCheckpoint } from '../domain/checkpoint';
import type {
  AutoSaveIntervalSeconds,
  Puzzle,
  ScanCheckpoint,
  ScanHistoryEntry,
  UserPreferences,
} from '../domain/models';

const KEYS = {
  PREFS: 'btc_puzzle_offline:prefs_v1',
  CUSTOM_PUZZLES: 'btc_puzzle_offline:custom_puzzles_v1',
  HISTORY: 'btc_puzzle_offline:scan_history_v1',
  CHECKPOINT: 'btc_puzzle_offline:scan_checkpoint_v1',
};

const MAX_HISTORY_ENTRIES = 200;

function isValidAutoSaveInterval(val: unknown): val is AutoSaveIntervalSeconds {
  return val === 5 || val === 10 || val === 30 || val === 60;
}

export function getDefaultPreferences(maxCores: number): UserPreferences {
  return {
    themePreference: 'SYSTEM',
    defaultMode: 'NORMAL',
    defaultStrategy: 'LINEAR',
    defaultWorkerCount: Math.min(1, Math.max(1, maxCores)),
    authorizationConfirmed: false,
    autoSaveIntervalSeconds: 10,
    useWebGpu: true,
  };
}

export function loadPreferences(maxCores: number): UserPreferences {
  const fallback = getDefaultPreferences(maxCores);
  try {
    const raw = window.localStorage.getItem(KEYS.PREFS);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      themePreference:
        parsed.themePreference === 'LIGHT' ||
        parsed.themePreference === 'DARK' ||
        parsed.themePreference === 'SYSTEM'
          ? parsed.themePreference
          : fallback.themePreference,
      defaultMode:
        parsed.defaultMode === 'NORMAL' ||
        parsed.defaultMode === 'TURBO' ||
        parsed.defaultMode === 'ULTRA'
          ? parsed.defaultMode
          : fallback.defaultMode,
      defaultStrategy:
        parsed.defaultStrategy === 'LINEAR' ||
        parsed.defaultStrategy === 'RANDOM' ||
        parsed.defaultStrategy === 'ZERO_OVERLAP'
          ? parsed.defaultStrategy
          : fallback.defaultStrategy,
      defaultWorkerCount:
        typeof parsed.defaultWorkerCount === 'number' &&
        Number.isFinite(parsed.defaultWorkerCount)
          ? Math.max(1, Math.min(Math.round(parsed.defaultWorkerCount), maxCores))
          : fallback.defaultWorkerCount,
      authorizationConfirmed: Boolean(parsed.authorizationConfirmed),
      autoSaveIntervalSeconds: isValidAutoSaveInterval(parsed.autoSaveIntervalSeconds)
        ? parsed.autoSaveIntervalSeconds
        : fallback.autoSaveIntervalSeconds,
      useWebGpu:
        typeof parsed.useWebGpu === 'boolean' ? parsed.useWebGpu : fallback.useWebGpu,
    };
  } catch {
    return fallback;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(KEYS.PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadCustomPuzzles(): Puzzle[] {
  try {
    const raw = window.localStorage.getItem(KEYS.CUSTOM_PUZZLES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: Number(item.id),
      title: String(item.title),
      address: String(item.address),
      balanceBtc: String(item.balanceBtc ?? '0.00'),
      startHex: String(item.startHex),
      endHex: String(item.endHex),
      source: 'USER_CUSTOM' as const,
    }));
  } catch {
    return [];
  }
}

export function saveCustomPuzzles(puzzles: Puzzle[]): void {
  try {
    const customOnly = puzzles.filter((p) => p.source === 'USER_CUSTOM');
    window.localStorage.setItem(KEYS.CUSTOM_PUZZLES, JSON.stringify(customOnly));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadHistory(): ScanHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(KEYS.HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as ScanHistoryEntry[];
  } catch {
    return [];
  }
}

/**
 * Persists strictly non-secret audit metadata. Private keys & WIFs are never stored.
 */
export function saveHistory(entries: ScanHistoryEntry[]): void {
  try {
    const trimmed = entries.slice(0, MAX_HISTORY_ENTRIES);
    window.localStorage.setItem(KEYS.HISTORY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadCheckpoint(): ScanCheckpoint | null {
  try {
    const raw = window.localStorage.getItem(KEYS.CHECKPOINT);
    if (!raw) return null;
    return sanitizeLoadedCheckpoint(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCheckpoint(checkpoint: ScanCheckpoint): void {
  try {
    window.localStorage.setItem(KEYS.CHECKPOINT, JSON.stringify(checkpoint));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function clearCheckpoint(): void {
  try {
    window.localStorage.removeItem(KEYS.CHECKPOINT);
  } catch {
    // Ignore storage errors cleanly
  }
}
