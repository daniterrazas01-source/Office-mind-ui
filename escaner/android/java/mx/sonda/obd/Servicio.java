package mx.sonda.obd;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Mantiene viva la app mientras hay un escáner conectado, aunque se apague la pantalla o se abra otra cosa. Sin esto Android
 * la congela a los pocos segundos y la conexión se cae. No hace nada más: los datos los sigue leyendo la pantalla principal.
 */
public class Servicio extends Service {
    private static final String SOLTAR = "mx.sonda.obd.SOLTAR";
    /** Por si algo sale mal y nadie lo suelta: el equipo no se queda despierto más de esto. */
    private static final long TOPE = 6 * 3600 * 1000L;
    private PowerManager.WakeLock despierto;

    /** Se llama con la app en pantalla. Se usa startService a propósito: startForegroundService truena la app si el aviso no se puede mostrar. */
    static void mantener(Context c, boolean si) {
        Intent i = new Intent(c, Servicio.class);
        try { if (si) c.startService(i); else c.stopService(i); } catch (IllegalStateException e) { /* desde segundo plano no se puede iniciar */ }
    }
    @Override public void onCreate() {
        super.onCreate();
        despierto = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sonda:escaner");
        despierto.setReferenceCounted(false);
    }
    @Override public int onStartCommand(Intent i, int f, int id) {
        if (i != null && SOLTAR.equals(i.getAction())) { MainActivity.soltar(); stopSelf(); return START_NOT_STICKY; }
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("conexion", "Conexión con el escáner", NotificationManager.IMPORTANCE_LOW));
        PendingIntent abrir = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent soltar = PendingIntent.getService(this, 1, new Intent(this, Servicio.class).setAction(SOLTAR), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "conexion").setSmallIcon(getResources().getIdentifier("icono_aviso", "drawable", getPackageName())).setContentTitle("Escáner conectado").setContentText("Leyendo el carro. Toca para volver.")
            .setContentIntent(abrir).setOngoing(true).setShowWhen(false).addAction(new Notification.Action.Builder(null, "Desconectar", soltar).build()).build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE); else startForeground(1, n);
            despierto.acquire(TOPE);
        } catch (RuntimeException e) { stopSelf(); } // Sin permiso: la app sigue funcionando mientras esté en pantalla.
        return START_NOT_STICKY;
    }
    /** El usuario cerró la app deslizándola: no hay que dejar el escáner tomado. */
    @Override public void onTaskRemoved(Intent i) { MainActivity.soltar(); stopSelf(); }
    @Override public void onDestroy() { if (despierto.isHeld()) despierto.release(); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
