package com.btcpuzzle.offline;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(
    name = "NativeScanner",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class NativeScannerPlugin extends Plugin {
    private static final String PREFS_NAME = "btc_puzzle_durable_vault";
    private static final String KEY_FOUND_VAULT = "found_keys_vault_json";
    private static final String KEY_CHECKPOINT = "scan_checkpoint_json";
    private static final String VAULT_FILE_NAME = "found_keys_vault.json";
    private static final String CHECKPOINT_FILE_NAME = "scan_checkpoint.json";

    private BroadcastReceiver stopReceiver;
    private boolean receiverRegistered = false;

    @Override
    public void load() {
        super.load();
        registerStopReceiver();
    }

    @Override
    protected void handleOnDestroy() {
        if (receiverRegistered && stopReceiver != null) {
            try {
                getContext().unregisterReceiver(stopReceiver);
            } catch (Exception ignored) {
            }
            receiverRegistered = false;
        }
        super.handleOnDestroy();
    }

    private void registerStopReceiver() {
        if (receiverRegistered) return;
        stopReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (ScannerForegroundService.BROADCAST_STOP_REQUESTED.equals(intent.getAction())) {
                    JSObject payload = new JSObject();
                    payload.put("reason", "notification_action");
                    notifyListeners("stopRequested", payload);
                }
            }
        };
        IntentFilter filter = new IntentFilter(ScannerForegroundService.BROADCAST_STOP_REQUESTED);
        ContextCompat.registerReceiver(
            getContext(),
            stopReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
        receiverRegistered = true;
    }

    @PluginMethod
    public void startForegroundScan(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
            return;
        }
        launchService(ScannerForegroundService.ACTION_START, call);
        call.resolve();
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        // Start foreground service regardless so wake lock & background scan work cleanly
        launchService(ScannerForegroundService.ACTION_START, call);
        call.resolve();
    }

    @PluginMethod
    public void updateNotification(PluginCall call) {
        launchService(ScannerForegroundService.ACTION_UPDATE, call);
        call.resolve();
    }

    @PluginMethod
    public void stopForegroundScan(PluginCall call) {
        Intent intent = new Intent(getContext(), ScannerForegroundService.class);
        intent.setAction(ScannerForegroundService.ACTION_STOP);
        getContext().startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void notifyMatchFound(PluginCall call) {
        Intent intent = new Intent(getContext(), ScannerForegroundService.class);
        intent.setAction(ScannerForegroundService.ACTION_NOTIFY_MATCH);
        intent.putExtra(ScannerForegroundService.EXTRA_LABEL, call.getString("label", "Match Found"));
        intent.putExtra(ScannerForegroundService.EXTRA_ADDRESS, call.getString("address", ""));
        intent.putExtra(ScannerForegroundService.EXTRA_FOUND_COUNT, call.getInt("foundCount", 1));
        getContext().startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void saveFoundKeys(PluginCall call) {
        String json = call.getString("json", "[]");
        boolean ok = writeDurableJson(VAULT_FILE_NAME, KEY_FOUND_VAULT, json);
        JSObject res = new JSObject();
        res.put("saved", ok);
        call.resolve(res);
    }

    @PluginMethod
    public void loadFoundKeys(PluginCall call) {
        String json = readDurableJson(VAULT_FILE_NAME, KEY_FOUND_VAULT, "[]");
        JSObject res = new JSObject();
        res.put("json", json);
        call.resolve(res);
    }

    @PluginMethod
    public void saveCheckpointNative(PluginCall call) {
        String json = call.getString("json", "");
        boolean ok = writeDurableJson(CHECKPOINT_FILE_NAME, KEY_CHECKPOINT, json);
        JSObject res = new JSObject();
        res.put("saved", ok);
        call.resolve(res);
    }

    @PluginMethod
    public void loadCheckpointNative(PluginCall call) {
        String json = readDurableJson(CHECKPOINT_FILE_NAME, KEY_CHECKPOINT, "");
        JSObject res = new JSObject();
        res.put("json", json);
        call.resolve(res);
    }

    @PluginMethod
    public void clearCheckpointNative(PluginCall call) {
        writeDurableJson(CHECKPOINT_FILE_NAME, KEY_CHECKPOINT, "");
        call.resolve();
    }

    private void launchService(String action, PluginCall call) {
        Intent intent = new Intent(getContext(), ScannerForegroundService.class);
        intent.setAction(action);
        intent.putExtra(ScannerForegroundService.EXTRA_LABEL, call.getString("label", "BTC Puzzle Scan"));
        intent.putExtra(ScannerForegroundService.EXTRA_WORKERS, call.getInt("workerCount", 1));
        Double speedVal = call.getDouble("keysPerSecond", 0.0);
        Double checkedVal = call.getDouble("keysChecked", 0.0);
        intent.putExtra(ScannerForegroundService.EXTRA_SPEED, speedVal != null ? speedVal.longValue() : 0L);
        intent.putExtra(ScannerForegroundService.EXTRA_CHECKED, checkedVal != null ? checkedVal.longValue() : 0L);
        intent.putExtra(ScannerForegroundService.EXTRA_PROGRESS, call.getString("progressLabel", "0.00%"));
        intent.putExtra(ScannerForegroundService.EXTRA_ELAPSED, call.getString("elapsedText", "00:00"));
        intent.putExtra(ScannerForegroundService.EXTRA_FOUND_COUNT, call.getInt("foundCount", 0));

        if (ScannerForegroundService.ACTION_START.equals(action)) {
            ContextCompat.startForegroundService(getContext(), intent);
        } else {
            getContext().startService(intent);
        }
    }

    private boolean writeDurableJson(String fileName, String prefKey, String json) {
        boolean prefOk = false;
        boolean fileOk = false;
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefOk = prefs.edit().putString(prefKey, json).commit();
        } catch (Exception ignored) {
        }

        try {
            File targetFile = new File(getContext().getFilesDir(), fileName);
            File tempFile = new File(getContext().getFilesDir(), fileName + ".tmp");
            try (FileOutputStream fos = new FileOutputStream(tempFile, false)) {
                fos.write(json.getBytes(StandardCharsets.UTF_8));
                fos.flush();
                fos.getFD().sync();
            }
            if (targetFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                targetFile.delete();
            }
            fileOk = tempFile.renameTo(targetFile);
        } catch (Exception ignored) {
        }
        return prefOk || fileOk;
    }

    private String readDurableJson(String fileName, String prefKey, String fallback) {
        try {
            File targetFile = new File(getContext().getFilesDir(), fileName);
            if (targetFile.exists() && targetFile.length() > 0) {
                try (FileInputStream fis = new FileInputStream(targetFile);
                     ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096];
                    int n;
                    while ((n = fis.read(buffer)) != -1) {
                        bos.write(buffer, 0, n);
                    }
                    String fromFile = bos.toString(StandardCharsets.UTF_8.name());
                    if (!fromFile.isEmpty()) {
                        return fromFile;
                    }
                }
            }
        } catch (Exception ignored) {
        }

        try {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String fromPref = prefs.getString(prefKey, fallback);
            return fromPref != null ? fromPref : fallback;
        } catch (Exception ignored) {
            return fallback;
        }
    }
}
