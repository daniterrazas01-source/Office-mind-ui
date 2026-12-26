package mx.sonda.obd;

import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.ArrayDeque;
import java.util.UUID;

/** Una conexión con el escáner: Bluetooth clásico, BLE o WiFi. */
@SuppressLint("MissingPermission")
abstract class Enlace {
    interface Oyente { void conectado(String modo); void dato(String s); void cerrado(String motivo); }

    final Oyente oyente;
    private boolean cerrado;
    /** La cerró el usuario, no se cayó. */
    volatile boolean suelta;
    Enlace(Oyente o) { oyente = o; }

    abstract void abrir();
    abstract void escribir(String s);
    abstract void soltar();

    final synchronized boolean vivo() { return !cerrado; }
    /** Cierra una sola vez y avisa el motivo. */
    final void cerrar(String motivo) {
        synchronized (this) { if (cerrado) return; cerrado = true; }
        suelta = motivo == null;
        soltar();
        oyente.cerrado(motivo);
    }
    /** Cómo se abrió, para el registro. */
    String modo() { return ""; }
    static void callar(Closeable c) { try { if (c != null) c.close(); } catch (IOException e) { /* ya estaba cerrado */ } }

    static Enlace crear(Context c, String tipo, String dir, Oyente o) {
        if ("wifi".equals(tipo)) return new Wifi(c, dir, o);
        BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
        if (a == null || !a.isEnabled()) return null;
        BluetoothDevice d = a.getRemoteDevice(dir);
        return "ble".equals(tipo) ? new Ble(c, d, o) : new Clasico(a, d, o);
    }

    // ── Lo común de un flujo de bytes ─────────────────────────────────
    private abstract static class Flujo extends Enlace {
        InputStream en; OutputStream sal;
        volatile long desde;
        Flujo(Oyente o) { super(o); }
        abstract void conectar() throws IOException;
        abstract String excusa();
        @Override void abrir() {
            new Thread(new Runnable() {
                @Override public void run() {
                    try { conectar(); } catch (Exception e) { cerrar(excusa()); return; }
                    if (!vivo()) { soltar(); return; }
                    desde = System.currentTimeMillis();
                    oyente.conectado(modo());
                    byte[] b = new byte[1024];
                    try {
                        for (int n; (n = en.read(b)) >= 0;) if (n > 0) oyente.dato(new String(b, 0, n, "ISO-8859-1"));
                        cerrar("Se perdió la conexión con el escáner.|fin de datos");
                    } catch (IOException e) { cerrar("Se perdió la conexión con el escáner.|" + e.getMessage()); }
                }
            }, "enlace").start();
        }
        @Override void escribir(String s) {
            try { sal.write(s.getBytes("ISO-8859-1")); sal.flush(); } catch (Exception e) { cerrar("Se perdió la conexión con el escáner.|al escribir: " + e.getMessage()); }
        }
    }

    // ── Bluetooth clásico (los ELM327 mini) ───────────────────────────
    private static final class Clasico extends Flujo {
        static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
        /** La forma de conectar que funcionó la última vez: al reconectar se empieza por ella. */
        private static volatile int buena = -1;
        private static final String[] MODOS = { "seguro", "no seguro", "canal 1" };
        private int usada;
        final BluetoothAdapter a; final BluetoothDevice d; volatile BluetoothSocket s;
        Clasico(BluetoothAdapter a, BluetoothDevice d, Oyente o) { super(o); this.a = a; this.d = d; }
        @Override void conectar() throws IOException {
            a.cancelDiscovery();
            IOException ultimo = null;
            // Vinculado: primero el modo seguro, que es el que usan Torque y Car Scanner.
            if (buena < 0) buena = d.getBondState() == BluetoothDevice.BOND_BONDED ? 0 : 1;
            // Muchos clones no publican bien su servicio: por eso el tercer intento va directo al canal 1.
            for (int k = 0; k < 3 && vivo(); k++) {
                int i = (buena + k) % 3;
                try {
                    s = i == 0 ? d.createRfcommSocketToServiceRecord(SPP) : i == 1 ? d.createInsecureRfcommSocketToServiceRecord(SPP) : (BluetoothSocket) d.getClass().getMethod("createRfcommSocket", int.class).invoke(d, 1);
                    s.connect();
                    en = s.getInputStream(); sal = s.getOutputStream();
                    buena = usada = i;
                    // Los clones necesitan un momento entre aceptar la conexión y el primer comando.
                    try { Thread.sleep(500); } catch (InterruptedException e) { /* sigue */ }
                    return;
                } catch (IOException e) { ultimo = e; callar(s); } catch (Exception e) { ultimo = new IOException(e); }
                try { Thread.sleep(300); } catch (InterruptedException e) { break; }
            }
            throw ultimo != null ? ultimo : new IOException("cancelado");
        }
        @Override String excusa() { return "El escáner no aceptó la conexión. Revisa que tenga luz, que ninguna otra app (como Torque) lo esté usando, y que esté vinculado en Bluetooth."; }
        @Override String modo() { return MODOS[usada]; }
        @Override void soltar() {
            // Si duró poco, la próxima vez se prueba con otra forma de conectar.
            if (desde > 0 && System.currentTimeMillis() - desde < 90000 && !suelta) buena = (usada + 1) % 3;
            callar(s);
        }
    }

    // ── WiFi ──────────────────────────────────────────────────────────
    private static final class Wifi extends Flujo {
        final Context c; final String dir; volatile Socket s;
        Wifi(Context c, String dir, Oyente o) { super(o); this.c = c; this.dir = dir; }
        @Override void conectar() throws IOException {
            String[] p = dir.split(":");
            int puerto = p.length > 1 ? Integer.parseInt(p[1].trim()) : 35000;
            // La red del escáner no tiene internet y Android preferiría los datos móviles: hay que amarrar el socket al WiFi.
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            s = null;
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities k = cm.getNetworkCapabilities(n);
                if (k != null && k.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) { s = n.getSocketFactory().createSocket(); break; }
            }
            if (s == null) s = new Socket();
            s.setTcpNoDelay(true);
            s.connect(new InetSocketAddress(p[0].trim(), puerto), 8000);
            en = s.getInputStream(); sal = s.getOutputStream();
        }
        @Override String excusa() { return "No se encontró el escáner en esa dirección. Conecta el teléfono a la red WiFi del escáner e intenta de nuevo."; }
        @Override void soltar() { callar(s); }
    }

    // ── Bluetooth de baja energía ─────────────────────────────────────
    private static final class Ble extends Enlace {
        static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805F9B34FB");
        final Context c; final BluetoothDevice d; volatile BluetoothGatt g;
        BluetoothGattCharacteristic escribe;
        final ArrayDeque<byte[]> fila = new ArrayDeque<>();
        boolean ocupado, listo; int trozo = 20;
        Ble(Context c, BluetoothDevice d, Oyente o) { super(o); this.c = c; this.d = d; }

        @Override void abrir() {
            g = d.connectGatt(c, false, new BluetoothGattCallback() {
                @Override public void onConnectionStateChange(BluetoothGatt x, int st, int e) {
                    if (e == BluetoothProfile.STATE_CONNECTED) { if (!x.requestMtu(185)) x.discoverServices(); } else if (e == BluetoothProfile.STATE_DISCONNECTED) cerrar(listo ? "Se perdió la conexión con el escáner.|BLE estado " + st : "El escáner BLE no aceptó la conexión.");
                }
                @Override public void onMtuChanged(BluetoothGatt x, int mtu, int st) { if (st == BluetoothGatt.GATT_SUCCESS) trozo = Math.max(20, mtu - 3); x.discoverServices(); }
                @Override public void onServicesDiscovered(BluetoothGatt x, int st) { if (!elegir(x)) cerrar("Este dispositivo BLE no parece un escáner OBD2."); }
                @Override public void onDescriptorWrite(BluetoothGatt x, BluetoothGattDescriptor q, int st) { if (!listo) { listo = true; oyente.conectado("BLE"); } }
                @Override public void onCharacteristicChanged(BluetoothGatt x, BluetoothGattCharacteristic k) {
                    byte[] v = k.getValue();
                    try { if (v != null) oyente.dato(new String(v, "ISO-8859-1")); } catch (java.io.UnsupportedEncodingException e) { throw new AssertionError(e); }
                }
                @Override public void onCharacteristicWrite(BluetoothGatt x, BluetoothGattCharacteristic k, int st) { synchronized (fila) { ocupado = false; } sigue(); }
            }, BluetoothDevice.TRANSPORT_LE);
        }
        /** Busca un servicio con un canal que avise y otro (o el mismo) donde escribir. */
        private boolean elegir(BluetoothGatt x) {
            for (BluetoothGattService s : x.getServices()) {
                String u = s.getUuid().toString();
                if (u.startsWith("00001800") || u.startsWith("00001801") || u.startsWith("0000180a") || u.startsWith("0000180f")) continue;
                BluetoothGattCharacteristic avisa = null, w = null;
                for (BluetoothGattCharacteristic k : s.getCharacteristics()) {
                    int p = k.getProperties();
                    if (avisa == null && (p & (BluetoothGattCharacteristic.PROPERTY_NOTIFY | BluetoothGattCharacteristic.PROPERTY_INDICATE)) != 0) avisa = k;
                    if ((p & (BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE)) != 0 && (w == null || w == avisa)) w = k;
                }
                if (avisa == null || w == null) continue;
                escribe = w;
                w.setWriteType((w.getProperties() & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0 ? BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE : BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
                x.setCharacteristicNotification(avisa, true);
                BluetoothGattDescriptor q = avisa.getDescriptor(CCCD);
                if (q == null) { listo = true; oyente.conectado("BLE"); return true; }
                q.setValue((avisa.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0 ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE);
                return x.writeDescriptor(q);
            }
            return false;
        }
        @Override void escribir(String s) {
            byte[] b;
            try { b = s.getBytes("ISO-8859-1"); } catch (java.io.UnsupportedEncodingException e) { throw new AssertionError(e); }
            synchronized (fila) { for (int i = 0; i < b.length; i += trozo) fila.add(java.util.Arrays.copyOfRange(b, i, Math.min(b.length, i + trozo))); }
            sigue();
        }
        private void sigue() {
            BluetoothGatt x = g;
            synchronized (fila) {
                if (ocupado || fila.isEmpty() || x == null || escribe == null) return;
                escribe.setValue(fila.peek());
                if (x.writeCharacteristic(escribe)) { fila.poll(); ocupado = true; }
            }
        }
        @Override void soltar() { BluetoothGatt x = g; g = null; if (x != null) { x.disconnect(); x.close(); } }
    }
}
