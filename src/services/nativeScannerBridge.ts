import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface ForegroundScanPayload {
  label: string;
  workerCount: number;
  keysPerSecond: number;
  keysChecked: number;
  progressLabel: string;
  elapsedText: string;
  foundCount: number;
}

export interface MatchNotificationPayload {
  label: string;
  address: string;
  foundCount: number;
}

interface NativeScannerPluginInterface {
  startForegroundScan(options: ForegroundScanPayload): Promise<void>;
  updateNotification(options: ForegroundScanPayload): Promise<void>;
  stopForegroundScan(): Promise<void>;
  notifyMatchFound(options: MatchNotificationPayload): Promise<void>;
  saveFoundKeys(options: { json: string }): Promise<{ saved: boolean }>;
  loadFoundKeys(): Promise<{ json: string }>;
  saveCheckpointNative(options: { json: string }): Promise<{ saved: boolean }>;
  loadCheckpointNative(): Promise<{ json: string }>;
  clearCheckpointNative(): Promise<void>;
  addListener(
    eventName: 'stopRequested',
    listenerFunc: (data: { reason?: string }) => void
  ): Promise<PluginListenerHandle>;
}

const NativeScanner = registerPlugin<NativeScannerPluginInterface>('NativeScanner');

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function startNativeForegroundScan(payload: ForegroundScanPayload): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await NativeScanner.startForegroundScan(payload);
  } catch {
    // Graceful no-op if native plugin unavailable
  }
}

export async function updateNativeForegroundNotification(
  payload: ForegroundScanPayload
): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await NativeScanner.updateNotification(payload);
  } catch {
    // Ignore transient notification update errors
  }
}

export async function stopNativeForegroundScan(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await NativeScanner.stopForegroundScan();
  } catch {
    // Ignore stop errors
  }
}

export async function notifyNativeMatchFound(payload: MatchNotificationPayload): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await NativeScanner.notifyMatchFound(payload);
  } catch {
    // Ignore alert errors
  }
}

export async function saveFoundKeysNative(json: string): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await NativeScanner.saveFoundKeys({ json });
    return Boolean(res?.saved);
  } catch {
    return false;
  }
}

export async function loadFoundKeysNative(): Promise<string | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await NativeScanner.loadFoundKeys();
    return typeof res?.json === 'string' ? res.json : null;
  } catch {
    return null;
  }
}

export async function saveCheckpointToNative(json: string): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await NativeScanner.saveCheckpointNative({ json });
    return Boolean(res?.saved);
  } catch {
    return false;
  }
}

export async function loadCheckpointFromNative(): Promise<string | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await NativeScanner.loadCheckpointNative();
    return typeof res?.json === 'string' && res.json.length > 0 ? res.json : null;
  } catch {
    return null;
  }
}

export async function clearCheckpointNative(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await NativeScanner.clearCheckpointNative();
  } catch {
    // Ignore clear errors
  }
}

export async function subscribeNativeStopRequested(
  onStop: () => void
): Promise<() => void> {
  if (!isNativeAndroid()) {
    return () => {};
  }
  try {
    const handle = await NativeScanner.addListener('stopRequested', () => {
      onStop();
    });
    return () => {
      void handle.remove().catch(() => {});
    };
  } catch {
    return () => {};
  }
}
