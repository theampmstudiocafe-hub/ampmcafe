package com.ampmcafe.pos.hardware;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;

import com.ampmcafe.pos.data.PosRepository;
import com.ampmcafe.pos.domain.EscPosReceiptRenderer;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.Set;
import java.util.UUID;

/**
 * 58mm Thermal ESC/POS Printer transport for Network (TCP 9100) and Bluetooth (Classic SPP).
 */
public final class PrinterManager {

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final int NETWORK_TIMEOUT_MS = 5000;

    private final Context appContext;

    public PrinterManager(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public static final class PrintResult {
        public final boolean printed;
        public final boolean skipped;
        public final String transport;
        public final String message;

        private PrintResult(boolean printed, boolean skipped, String transport, String message) {
            this.printed = printed;
            this.skipped = skipped;
            this.transport = transport;
            this.message = message;
        }

        public static PrintResult ok(String transport, String message) {
            return new PrintResult(true, false, transport, message);
        }

        public static PrintResult skipped(String message) {
            return new PrintResult(false, true, "none", message);
        }

        public static PrintResult failed(String transport, String message) {
            return new PrintResult(false, false, transport, message);
        }

        public JSONObject toJson() throws JSONException {
            JSONObject o = new JSONObject();
            o.put("printed", printed);
            o.put("skipped", skipped);
            o.put("transport", transport);
            o.put("message", message);
            return o;
        }
    }

    public boolean hasBluetoothConnectPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        return appContext.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED;
    }

    @SuppressLint("MissingPermission")
    public JSONObject listPairedBluetoothDevices() throws JSONException {
        JSONObject res = new JSONObject();
        JSONArray devicesArr = new JSONArray();
        res.put("devices", devicesArr);

        BluetoothManager bm = (BluetoothManager) appContext.getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = bm != null ? bm.getAdapter() : BluetoothAdapter.getDefaultAdapter();
        if (adapter == null) {
            res.put("available", false);
            res.put("error", "Bluetooth is not supported on this device");
            return res;
        }
        if (!hasBluetoothConnectPermission()) {
            res.put("available", false);
            res.put("error", "Bluetooth permission not granted. Allow Nearby Devices in Android Settings.");
            return res;
        }
        if (!adapter.isEnabled()) {
            res.put("available", false);
            res.put("error", "Bluetooth is turned off. Enable Bluetooth and pair your 58mm printer first.");
            return res;
        }

        res.put("available", true);
        Set<BluetoothDevice> bonded = adapter.getBondedDevices();
        if (bonded != null) {
            for (BluetoothDevice dev : bonded) {
                JSONObject d = new JSONObject();
                d.put("name", dev.getName() != null ? dev.getName() : "Unnamed Bluetooth Device");
                d.put("address", dev.getAddress());
                devicesArr.put(d);
            }
        }
        return res;
    }

    public PrintResult printAsciiReceipt(PosRepository.PrinterConfig cfg, String asciiReceipt) {
        return printAsciiSlip(cfg, asciiReceipt, cfg != null && cfg.openCashDrawer);
    }

    public PrintResult printAsciiSlip(PosRepository.PrinterConfig cfg, String asciiText, boolean pulseCashDrawer) {
        if (cfg == null || "none".equals(cfg.mode)) {
            return PrintResult.skipped("No physical printer configured (preview only). Configure in Setup > Printer.");
        }
        byte[] payload = EscPosReceiptRenderer.toEscPosBytes(asciiText, pulseCashDrawer);
        if ("network".equals(cfg.mode)) {
            return sendOverNetwork(cfg.networkHost, cfg.networkPort, payload);
        }
        if ("bluetooth".equals(cfg.mode)) {
            return sendOverBluetooth(cfg.bluetoothAddress, payload);
        }
        return PrintResult.failed(cfg.mode, "Unsupported printer mode: " + cfg.mode);
    }

    private PrintResult sendOverNetwork(String host, int port, byte[] payload) {
        if (host == null || host.trim().isEmpty()) {
            return PrintResult.failed("network", "Network printer IP address is not configured");
        }
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host.trim(), port), NETWORK_TIMEOUT_MS);
            socket.setSoTimeout(NETWORK_TIMEOUT_MS);
            OutputStream out = socket.getOutputStream();
            out.write(payload);
            out.flush();
            return PrintResult.ok("network", "Sent to network printer " + host.trim() + ":" + port);
        } catch (IOException e) {
            return PrintResult.failed("network", "Network print failed (" + host.trim() + ":" + port + "): " + e.getMessage());
        }
    }

    @SuppressLint("MissingPermission")
    private PrintResult sendOverBluetooth(String address, byte[] payload) {
        if (address == null || address.trim().isEmpty()) {
            return PrintResult.failed("bluetooth", "Bluetooth printer MAC address is not configured");
        }
        if (!hasBluetoothConnectPermission()) {
            return PrintResult.failed("bluetooth", "Missing BLUETOOTH_CONNECT permission");
        }
        BluetoothManager bm = (BluetoothManager) appContext.getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = bm != null ? bm.getAdapter() : BluetoothAdapter.getDefaultAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            return PrintResult.failed("bluetooth", "Bluetooth adapter is unavailable or disabled");
        }

        BluetoothSocket socket = null;
        try {
            BluetoothDevice device = adapter.getRemoteDevice(address.trim());
            socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
            try {
                socket.connect();
            } catch (IOException primaryEx) {
                try {
                    socket.close();
                } catch (IOException ignored) {}
                // Standard fallback for some Android 58mm thermal printers on channel 1
                socket = (BluetoothSocket) device.getClass()
                        .getMethod("createRfcommSocket", int.class)
                        .invoke(device, 1);
                if (socket == null) throw primaryEx;
                socket.connect();
            }

            OutputStream out = socket.getOutputStream();
            out.write(payload);
            out.flush();
            // Short drain wait so cheap 58mm BT buffers receive all bytes before disconnect
            try {
                Thread.sleep(250);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            return PrintResult.ok("bluetooth", "Sent to Bluetooth printer " + address.trim());
        } catch (Exception e) {
            return PrintResult.failed("bluetooth", "Bluetooth print failed (" + address.trim() + "): " + e.getMessage());
        } finally {
            if (socket != null) {
                try {
                    socket.close();
                } catch (IOException ignored) {}
            }
        }
    }
}
