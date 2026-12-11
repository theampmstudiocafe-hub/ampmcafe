package com.ampmcafe.pos.hub;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import com.ampmcafe.pos.MainActivity;
import com.ampmcafe.pos.R;
import com.ampmcafe.pos.data.PosLiveBillingRepository;
import com.ampmcafe.pos.data.PosRepository;
import com.ampmcafe.pos.hardware.PrinterManager;

import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Enumeration;

/**
 * Counter Tablet Hub Foreground Service.
 * Hosts local SQLite API + static offline UI on port 8765 (0.0.0.0:8765).
 */
public final class PosHubService extends Service {

    public static final int HUB_PORT = 8765;
    private static final String CHANNEL_ID = "pos_hub_channel";
    private static final int NOTIFICATION_ID = 1001;

    private static volatile boolean hubRunning = false;

    private LocalHttpServer httpServer;
    private Thread startupThread;

    public static boolean isHubRunning() {
        return hubRunning;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        startHubForeground("127.0.0.1");
        startHttpServerAsync();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!hubRunning) {
            startHttpServerAsync();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        hubRunning = false;
        if (httpServer != null) {
            httpServer.stop();
            httpServer = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private synchronized void startHttpServerAsync() {
        if (httpServer != null && httpServer.isRunning()) {
            hubRunning = true;
            return;
        }
        if (startupThread != null && startupThread.isAlive()) {
            return;
        }
        startupThread = new Thread(() -> {
            try {
                PosRepository repo = new PosRepository(this);
                PosLiveBillingRepository liveRepo = new PosLiveBillingRepository(repo);
                PrinterManager printerManager = new PrinterManager(this);
                PosApiRouter router = new PosApiRouter(repo, liveRepo, printerManager, PosHubService::detectLanIp, HUB_PORT);
                LocalHttpServer server = new LocalHttpServer(HUB_PORT, getAssets(), router);
                server.start();
                synchronized (PosHubService.this) {
                    httpServer = server;
                    hubRunning = true;
                }
                String lanIp = detectLanIp();
                updateNotification(lanIp);
            } catch (IOException e) {
                hubRunning = false;
            }
        }, "PosHubStartup");
        startupThread.setDaemon(true);
        startupThread.start();
    }

    private void createNotificationChannel() {
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Offline POS Hub Service",
                NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Runs local SQLite POS hub server on port " + HUB_PORT);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification(String hostIp) {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );

        return new Notification.Builder(this, CHANNEL_ID)
                .setContentTitle("Offline POS Hub Active")
                .setContentText("SQLite Hub listening on " + hostIp + ":" + HUB_PORT)
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
    }

    private void startHubForeground(String hostIp) {
        Notification notification = buildNotification(hostIp);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void updateNotification(String hostIp) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.notify(NOTIFICATION_ID, buildNotification(hostIp));
        }
    }

    public static String detectLanIp() {
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface nif = ifaces.nextElement();
                if (!nif.isUp() || nif.isLoopback()) continue;
                Enumeration<InetAddress> addrs = nif.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {}
        return "127.0.0.1";
    }
}
