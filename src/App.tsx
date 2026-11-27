import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  History,
  LayoutDashboard,
  Library,
  Play,
  Scissors,
  Settings,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { ConfigureScreen } from './components/ConfigureScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { HistoryScreen } from './components/HistoryScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PuzzleLibraryScreen } from './components/PuzzleLibraryScreen';
import { RangeSplitterScreen } from './components/RangeSplitterScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { loadBundledPuzzles } from './data/bundledPuzzles';
import { parsePuzzleCsv } from './data/csvParser';
import {
  clearCheckpoint,
  hydrateDurableState,
  loadCheckpoint,
  loadCustomPuzzles,
  loadFoundKeys,
  loadHistory,
  loadPreferences,
  persistFoundKeyDurable,
  removeFoundKeyDurable,
  saveCheckpoint,
  saveCustomPuzzles,
  saveHistory,
  savePreferences,
} from './data/storage';
import {
  clearNonMatchHistory,
  mergeFoundKeys,
  mergeHistoryEntries,
} from './data/vaultMerge';
import { decodeP2pkhAddressToHash160 } from './crypto/bitcoinAddressCodec';
import type { ConfigureFormState } from './domain/formState';
import type {
  AppRoute,
  AutoSaveIntervalSeconds,
  FoundKeyRecord,
  PerformanceModeId,
  Puzzle,
  PuzzleFilter,
  ScanCheckpoint,
  ScanHistoryEntry,
  ScanRequest,
  ScanSessionState,
  SearchStrategy,
  ThemePreference,
  UserPreferences,
} from './domain/models';
import { parseHexScalar, validateScanInput } from './domain/validation';
import { ScanCoordinator, readDeviceTelemetry } from './services/scanCoordinator';

const DESKTOP_NAV_ITEMS: { id: AppRoute; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Scan', icon: LayoutDashboard },
  { id: 'configure', label: 'Verify', icon: SlidersHorizontal },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'splitter', label: 'Splitter', icon: Scissors },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV_ITEMS: { id: AppRoute; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Scan', icon: LayoutDashboard },
  { id: 'configure', label: 'Verify', icon: SlidersHorizontal },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'history', label: 'History', icon: History },
];

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'Scanner',
  configure: 'Verify',
  library: 'Puzzle Library',
  splitter: 'Range Splitter',
  history: 'History & Vault',
  settings: 'Settings',
};

function buildInitialForm(prefs: UserPreferences, maxCores: number): ConfigureFormState {
  const base: Omit<ConfigureFormState, 'validation'> = {
    label: 'Custom Verification',
    address: '',
    startHex: '',
    endHex: '',
    source: 'USER_CUSTOM',
    mode: prefs.defaultMode,
    strategy: prefs.defaultStrategy,
    workerCount: Math.max(1, Math.min(prefs.defaultWorkerCount, maxCores)),
    useWebGpu: prefs.useWebGpu,
    authorizationConfirmed: prefs.authorizationConfirmed,
  };
  return {
    ...base,
    validation: validateScanInput({
      label: base.label,
      addressInput: base.address,
      startHexInput: base.startHex,
      endHexInput: base.endHex,
      mode: base.mode,
      strategy: base.strategy,
      workerCount: base.workerCount,
      maxCores,
      authorizationConfirmed: base.authorizationConfirmed,
      source: base.source,
      useWebGpu: base.useWebGpu,
    }),
  };
}

export default function App() {
  const maxCores = useMemo(
    () => Math.max(1, typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4),
    []
  );

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences(maxCores));
  const [customPuzzles, setCustomPuzzles] = useState<Puzzle[]>(() => loadCustomPuzzles());
  const bundledPuzzles = useMemo(() => loadBundledPuzzles(), []);
  const [foundKeys, setFoundKeys] = useState<FoundKeyRecord[]>(() => loadFoundKeys());
  const [history, setHistory] = useState<ScanHistoryEntry[]>(() => loadHistory());
  const [savedCheckpoint, setSavedCheckpoint] = useState<ScanCheckpoint | null>(() =>
    loadCheckpoint()
  );

  const foundKeysCountRef = useRef(foundKeys.length);
  foundKeysCountRef.current = foundKeys.length;

  const [searchQuery, setSearchQuery] = useState('');
  const [puzzleFilter, setPuzzleFilter] = useState<PuzzleFilter>('ALL');
  const [importBanner, setImportBanner] = useState<string | null>(null);
  const [splitterSeed, setSplitterSeed] = useState<{
    key: number;
    label: string;
    startHex: string;
    endHex: string;
    address: string;
  } | null>(null);

  const [form, setForm] = useState<ConfigureFormState>(() =>
    buildInitialForm(loadPreferences(maxCores), maxCores)
  );

  const [session, setSession] = useState<ScanSessionState>(() => ({
    status: 'IDLE',
    activeLabel: '',
    targetAddress: '',
    startHex: '',
    endHex: '',
    mode: preferences.defaultMode,
    strategy: preferences.defaultStrategy,
    workerCount: preferences.defaultWorkerCount,
    keysChecked: 0,
    totalKeysDisplay: '0',
    progressFraction: null,
    progressPercentLabel: '0.00%',
    keysPerSecond: 0,
    elapsedMillis: 0,
    lastSavedMillis: null,
    statusMessage: 'Ready for offline verification',
    matchResult: null,
    telemetry: {
      cpuCores: maxCores,
      batteryPercent: null,
      isCharging: false,
      deviceMemoryGb: null,
    },
    workerLocations: [],
    visitedBuckets: [],
    visitedBucketsCount: 0,
    recentRandomJumps: [],
  }));

  const coordinatorRef = useRef<ScanCoordinator | null>(null);
  if (!coordinatorRef.current) {
    coordinatorRef.current = new ScanCoordinator();
  }

  useEffect(() => {
    void readDeviceTelemetry().then((telemetry) => {
      setSession((prev) => ({ ...prev, telemetry }));
    });

    // Hydrate found keys, history, and checkpoints from IndexedDB + Android Native Vault
    void hydrateDurableState().then((hydrated) => {
      if (hydrated.foundKeys.length > 0) {
        setFoundKeys((prev) => mergeFoundKeys(hydrated.foundKeys, prev));
      }
      if (hydrated.history.length > 0) {
        setHistory((prev) => mergeHistoryEntries(hydrated.history, prev));
      }
      if (hydrated.checkpoint) {
        setSavedCheckpoint((prev) => {
          if (!prev || hydrated.checkpoint!.savedAtMillis > prev.savedAtMillis) {
            return hydrated.checkpoint;
          }
          return prev;
        });
      }
    });

    return () => {
      coordinatorRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    const applyTheme = (dark: boolean) => {
      document.documentElement.classList.toggle('dark', dark);
    };

    if (preferences.themePreference === 'DARK') {
      applyTheme(true);
      return;
    }
    if (preferences.themePreference === 'LIGHT') {
      applyTheme(false);
      return;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(media.matches);
    const handler = (e: MediaQueryListEvent) => applyTheme(e.matches);
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [preferences.themePreference]);

  const flushCheckpointSave = useCallback((): ScanCheckpoint | null => {
    const snapshot = coordinatorRef.current?.getCheckpointSnapshot();
    if (!snapshot) return null;
    saveCheckpoint(snapshot);
    setSavedCheckpoint(snapshot);
    setSession((prev) => ({ ...prev, lastSavedMillis: snapshot.savedAtMillis }));
    return snapshot;
  }, []);

  useEffect(() => {
    if (session.status !== 'RUNNING') return;

    const intervalMs = preferences.autoSaveIntervalSeconds * 1000;
    const timer = window.setInterval(() => {
      flushCheckpointSave();
    }, intervalMs);

    const handlePageExit = () => {
      flushCheckpointSave();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushCheckpointSave();
      }
    };

    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [session.status, preferences.autoSaveIntervalSeconds, flushCheckpointSave]);

  const revalidateForm = useCallback(
    (next: Omit<ConfigureFormState, 'validation'>): ConfigureFormState => ({
      ...next,
      validation: validateScanInput({
        label: next.label,
        addressInput: next.address,
        startHexInput: next.startHex,
        endHexInput: next.endHex,
        mode: next.mode,
        strategy: next.strategy,
        workerCount: next.workerCount,
        maxCores,
        authorizationConfirmed: next.authorizationConfirmed,
        source: next.source,
        useWebGpu: next.useWebGpu,
      }),
    }),
    [maxCores]
  );

  const updateFormFields = useCallback(
    (updater: (prev: ConfigureFormState) => Omit<ConfigureFormState, 'validation'>) => {
      setForm((prev) => revalidateForm(updater(prev)));
    },
    [revalidateForm]
  );

  const allPuzzles = useMemo(
    () =>
      [...customPuzzles, ...bundledPuzzles].sort(
        (a, b) => a.id - b.id || a.source.localeCompare(b.source)
      ),
    [customPuzzles, bundledPuzzles]
  );

  const filteredPuzzles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPuzzles.filter((puzzle) => {
      const matchesFilter =
        puzzleFilter === 'ALL' ||
        (puzzleFilter === 'ACTIVE_SNAPSHOT' && puzzle.source === 'BUNDLED_ACTIVE') ||
        (puzzleFilter === 'ARCHIVE' && puzzle.source === 'BUNDLED_ARCHIVE') ||
        (puzzleFilter === 'CUSTOM' && puzzle.source === 'USER_CUSTOM');

      if (!matchesFilter) return false;
      if (!q) return true;

      return (
        String(puzzle.id).includes(q) ||
        puzzle.title.toLowerCase().includes(q) ||
        puzzle.address.toLowerCase().includes(q)
      );
    });
  }, [allPuzzles, searchQuery, puzzleFilter]);

  const handleSelectPuzzle = (puzzle: Puzzle) => {
    updateFormFields((prev) => ({
      ...prev,
      label: `#${puzzle.id} · ${puzzle.title}`,
      address: puzzle.address,
      startHex: puzzle.startHex,
      endHex: puzzle.endHex,
      source: puzzle.source,
    }));
    setRoute('configure');
  };

  const handleSplitPuzzle = (puzzle: Puzzle) => {
    setSplitterSeed({
      key: Date.now(),
      label: `#${puzzle.id} · ${puzzle.title}`,
      startHex: puzzle.startHex,
      endHex: puzzle.endHex,
      address: puzzle.address,
    });
    setRoute('splitter');
  };

  const handleUseSliceInVerify = (startHex: string, endHex: string) => {
    updateFormFields((prev) => ({
      ...prev,
      startHex,
      endHex,
    }));
    setRoute('configure');
  };

  const handleLoadVector10 = () => {
    updateFormFields((prev) => ({
      ...prev,
      label: '#10 · Puzzle 10',
      address: '1LeBZP5QCwwgXRtmVUvTVrraqPUokyLHqe',
      startHex: '200',
      endHex: '3ff',
      source: 'BUNDLED_ARCHIVE',
    }));
  };

  const handleMaxPower = useCallback(() => {
    updateFormFields((p) => ({
      ...p,
      mode: 'ULTRA',
      workerCount: maxCores,
    }));
  }, [maxCores, updateFormFields]);

  const startScanCallbacks = useMemo(
    () => ({
      onStateChange: (updater: (prev: ScanSessionState) => ScanSessionState) => setSession(updater),
      getFoundCount: () => foundKeysCountRef.current,
      onStoppedCheckpoint: (cp: ScanCheckpoint) => {
        saveCheckpoint(cp);
        setSavedCheckpoint(cp);
      },
      onCompleteRecord: (entry: ScanHistoryEntry) => {
        if (entry.outcome === 'MATCH_FOUND' || entry.outcome === 'COMPLETED_NO_MATCH') {
          clearCheckpoint();
          setSavedCheckpoint(null);
        }

        if (
          entry.outcome === 'MATCH_FOUND' &&
          entry.foundPrivateKeyHex &&
          entry.foundWifCompressed
        ) {
          const record: FoundKeyRecord = {
            id: `vault-${entry.id}`,
            foundAtMillis: entry.timestampMillis,
            label: entry.label,
            address: entry.targetAddress,
            privateKeyHex: entry.foundPrivateKeyHex,
            wifCompressed: entry.foundWifCompressed,
            startHex: entry.startHex,
            endHex: entry.endHex,
            strategyName: entry.strategyName,
            keysChecked: entry.keysChecked,
          };
          setFoundKeys((prev) => mergeFoundKeys([record], prev));
          void persistFoundKeyDurable(record).then((synced) => {
            setFoundKeys((prev) => mergeFoundKeys(synced, prev));
          });
        }

        setHistory((prev) => {
          const next = mergeHistoryEntries([entry], prev);
          saveHistory(next);
          return next;
        });
      },
    }),
    []
  );

  const handleStartScan = () => {
    if (session.status === 'RUNNING') return;
    const validated = revalidateForm(form);
    setForm(validated);
    if (!validated.validation.request) return;

    clearCheckpoint();
    setSavedCheckpoint(null);
    setSession((prev) => ({ ...prev, lastSavedMillis: null }));
    setRoute('dashboard');
    coordinatorRef.current?.start(validated.validation.request, startScanCallbacks);
  };

  const handleResumeCheckpoint = () => {
    if (session.status === 'RUNNING' || !savedCheckpoint) return;
    const cp = savedCheckpoint;
    try {
      const targetHash160 = decodeP2pkhAddressToHash160(cp.targetAddress);
      const startKey = parseHexScalar(cp.startHex);
      const endKey = parseHexScalar(cp.endHex);
      if (endKey < startKey) return;

      const safeWorkerCount = Math.max(1, Math.min(cp.workerCount, maxCores));
      const req: ScanRequest = {
        label: cp.label,
        targetAddress: cp.targetAddress,
        targetHash160,
        startKey,
        endKey,
        startHexNormalized: cp.startHex,
        endHexNormalized: cp.endHex,
        mode: cp.mode,
        strategy: cp.strategy,
        workerCount: safeWorkerCount,
        source: cp.source,
        totalKeys: endKey - startKey + 1n,
        useWebGpu: preferences.useWebGpu,
      };

      updateFormFields(() => ({
        label: cp.label,
        address: cp.targetAddress,
        startHex: cp.startHex,
        endHex: cp.endHex,
        source: cp.source,
        mode: cp.mode,
        strategy: cp.strategy,
        workerCount: safeWorkerCount,
        useWebGpu: preferences.useWebGpu,
        authorizationConfirmed: true,
      }));
      setPreferences((prev) =>
        prev.authorizationConfirmed ? prev : { ...prev, authorizationConfirmed: true }
      );
      setSession((prev) => ({ ...prev, lastSavedMillis: cp.savedAtMillis }));
      setRoute('dashboard');
      coordinatorRef.current?.start(req, startScanCallbacks, cp);
    } catch {
      clearCheckpoint();
      setSavedCheckpoint(null);
    }
  };

  const handleDiscardCheckpoint = () => {
    clearCheckpoint();
    setSavedCheckpoint(null);
  };

  const handleManualSaveCheckpoint = () => {
    flushCheckpointSave();
  };

  const handleStopScan = () => {
    coordinatorRef.current?.stop();
  };

  const handleClearMatch = () => {
    setSession((prev) => {
      if (prev.status === 'RUNNING') return prev;
      return {
        ...prev,
        status: 'IDLE',
        matchResult: null,
        statusMessage: 'Ready for offline verification',
        keysChecked: 0,
        progressFraction: null,
        progressPercentLabel: '0.00%',
        keysPerSecond: 0,
        elapsedMillis: 0,
        lastSavedMillis: null,
        workerLocations: [],
        visitedBuckets: [],
        visitedBucketsCount: 0,
        recentRandomJumps: [],
      };
    });
  };

  const handleImportCsvText = (csvText: string) => {
    const parsed = parsePuzzleCsv(csvText, 'USER_CUSTOM');
    if (parsed.puzzles.length === 0) {
      setImportBanner(`Import failed: 0 valid rows found (${parsed.skippedRows} skipped)`);
      return;
    }
    const next = [...parsed.puzzles, ...customPuzzles];
    setCustomPuzzles(next);
    saveCustomPuzzles(next);
    setPuzzleFilter('CUSTOM');
    setImportBanner(
      `Imported ${parsed.puzzles.length} custom puzzle(s) (${parsed.skippedRows} skipped)`
    );
  };

  const handleClearCustomPuzzles = () => {
    setCustomPuzzles([]);
    saveCustomPuzzles([]);
    setImportBanner('Cleared user-imported custom puzzles');
  };

  const handleClearHistory = () => {
    setHistory((prev) => {
      const kept = clearNonMatchHistory(prev);
      saveHistory(kept);
      return kept;
    });
  };

  const handleRemoveFoundKey = (id: string) => {
    void removeFoundKeyDurable(id).then((next) => {
      setFoundKeys(next);
    });
  };

  const handleThemeChange = (theme: ThemePreference) => {
    setPreferences((prev) => ({ ...prev, themePreference: theme }));
  };

  const handleDefaultModeChange = (mode: PerformanceModeId) => {
    setPreferences((prev) => ({ ...prev, defaultMode: mode }));
  };

  const handleDefaultStrategyChange = (strategy: SearchStrategy) => {
    setPreferences((prev) => ({ ...prev, defaultStrategy: strategy }));
  };

  const handleDefaultWorkersChange = (count: number) => {
    setPreferences((prev) => ({
      ...prev,
      defaultWorkerCount: Math.max(1, Math.min(count, maxCores)),
    }));
  };

  const handleAutoSaveIntervalChange = (seconds: AutoSaveIntervalSeconds) => {
    setPreferences((prev) => ({
      ...prev,
      autoSaveIntervalSeconds: seconds,
    }));
  };

  const handleDefaultWebGpuChange = (enabled: boolean) => {
    setPreferences((prev) => ({
      ...prev,
      useWebGpu: enabled,
    }));
  };

  const isRunning = session.status === 'RUNNING';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white px-4 py-5 md:flex dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="px-2 pb-5">
            <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-slate-100">
              BTC Puzzle Offline
            </span>
          </div>

          <nav aria-label="Primary navigation" className="space-y-1">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoute(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'history' && foundKeys.length > 0 && (
                    <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {foundKeys.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 px-2 pt-4 text-xs text-slate-500 whitespace-nowrap dark:border-slate-800 dark:text-slate-400">
          Offline secp256k1 · Power-safe vault
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        <header className="safe-top sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3.5 backdrop-blur-sm md:h-16 md:px-8 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="truncate text-sm font-bold tracking-tight text-slate-900 md:hidden dark:text-slate-100">
              BTC Puzzle
            </span>
            <span className="hidden truncate text-sm font-medium text-slate-600 md:inline dark:text-slate-400">
              <span>Workspace / </span>
              <span className="text-slate-900 dark:text-slate-100">{ROUTE_TITLES[route]}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton variant="compact" />

            {isRunning ? (
              <button
                type="button"
                onClick={handleStopScan}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : form.validation.isValid ? (
              <button
                type="button"
                onClick={handleStartScan}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-800 whitespace-nowrap shrink-0 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Scan</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRoute('configure')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-slate-200"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Configure</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setRoute('settings')}
              aria-label="Open Settings"
              aria-current={route === 'settings' ? 'page' : undefined}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border transition-colors md:hidden ${
                route === 'settings'
                  ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <OfflineIndicator />

        <main className="mx-auto w-full max-w-6xl flex-1 p-3.5 md:p-8">
          <div key={route} className="animate-route-in">
            {route === 'dashboard' && (
              <DashboardScreen
                session={session}
                form={form}
                maxCores={maxCores}
                foundKeysCount={foundKeys.length}
                savedCheckpoint={savedCheckpoint}
                autoSaveIntervalSeconds={preferences.autoSaveIntervalSeconds}
                onStartScan={handleStartScan}
                onStopScan={handleStopScan}
                onClearMatch={handleClearMatch}
                onOpenConfigure={() => setRoute('configure')}
                onOpenHistory={() => setRoute('history')}
                onMaxPower={handleMaxPower}
                onResumeCheckpoint={handleResumeCheckpoint}
                onDiscardCheckpoint={handleDiscardCheckpoint}
                onManualSaveCheckpoint={handleManualSaveCheckpoint}
                onAutoSaveIntervalChange={handleAutoSaveIntervalChange}
              />
            )}

            {route === 'configure' && (
              <ConfigureScreen
                form={form}
                maxCores={maxCores}
                telemetry={session.telemetry}
                isRunning={isRunning}
                onLabelChange={(value) => updateFormFields((p) => ({ ...p, label: value }))}
                onAddressChange={(value) =>
                  updateFormFields((p) => ({ ...p, address: value, source: 'USER_CUSTOM' }))
                }
                onStartHexChange={(value) => updateFormFields((p) => ({ ...p, startHex: value }))}
                onEndHexChange={(value) => updateFormFields((p) => ({ ...p, endHex: value }))}
                onModeChange={(mode) => {
                  const suggested = mode === 'NORMAL' ? 1 : maxCores;
                  updateFormFields((p) => ({ ...p, mode, workerCount: suggested }));
                }}
                onStrategyChange={(strategy) => updateFormFields((p) => ({ ...p, strategy }))}
                onWorkerCountChange={(count) =>
                  updateFormFields((p) => ({
                    ...p,
                    workerCount: Math.max(1, Math.min(count, maxCores)),
                  }))
                }
                onUseWebGpuChange={(useWebGpu) => updateFormFields((p) => ({ ...p, useWebGpu }))}
                onMaxPower={handleMaxPower}
                onAuthorizationChange={(confirmed) => {
                  updateFormFields((p) => ({ ...p, authorizationConfirmed: confirmed }));
                  setPreferences((prev) => ({ ...prev, authorizationConfirmed: confirmed }));
                }}
                onLoadVector10={handleLoadVector10}
                onOpenSplitter={() => setRoute('splitter')}
                onStartScan={handleStartScan}
              />
            )}

            {route === 'library' && (
              <PuzzleLibraryScreen
                allPuzzles={allPuzzles}
                filteredPuzzles={filteredPuzzles}
                query={searchQuery}
                filter={puzzleFilter}
                importBanner={importBanner}
                onQueryChange={setSearchQuery}
                onFilterChange={setPuzzleFilter}
                onSelectPuzzle={handleSelectPuzzle}
                onSplitPuzzle={handleSplitPuzzle}
                onOpenSplitter={() => setRoute('splitter')}
                onImportCsvText={handleImportCsvText}
                onDismissBanner={() => setImportBanner(null)}
                onClearCustomPuzzles={handleClearCustomPuzzles}
              />
            )}

            {route === 'splitter' && (
              <RangeSplitterScreen
                key={splitterSeed?.key ?? 'default'}
                initialRange={splitterSeed}
                activeFormRange={{
                  startHex: form.startHex,
                  endHex: form.endHex,
                  address: form.address,
                }}
                onUseSliceInVerify={handleUseSliceInVerify}
              />
            )}

            {route === 'history' && (
              <HistoryScreen
                foundKeys={foundKeys}
                entries={history}
                onClearHistory={handleClearHistory}
                onRemoveFoundKey={handleRemoveFoundKey}
                onOpenConfigure={() => setRoute('configure')}
              />
            )}

            {route === 'settings' && (
              <SettingsScreen
                preferences={preferences}
                maxCores={maxCores}
                onThemeChange={handleThemeChange}
                onDefaultModeChange={handleDefaultModeChange}
                onDefaultStrategyChange={handleDefaultStrategyChange}
                onDefaultWorkersChange={handleDefaultWorkersChange}
                onAutoSaveIntervalChange={handleAutoSaveIntervalChange}
                onUseWebGpuChange={handleDefaultWebGpuChange}
              />
            )}
          </div>
        </main>
      </div>

      {/* Roomy 4-Tab Android Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-20 flex min-h-[60px] items-center justify-around border-t border-slate-200 bg-white/95 px-2 backdrop-blur-sm md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          const showVaultCount = item.id === 'history' && foundKeys.length > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
                active
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="whitespace-nowrap">
                {showVaultCount ? `${item.label} (${foundKeys.length})` : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
