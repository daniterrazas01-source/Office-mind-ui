package mx.sonda.obd;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanResult;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Una sola pantalla: la app web que viene dentro del APK, más un puente hacia el Bluetooth. */
@SuppressLint("MissingPermission")
public class MainActivity extends Activity {
    /** Dónde preguntar por versiones nuevas: primero la rama donde se trabaja y luego la principal, por si aquella ya no existe. */
    private static final String CASA = "https://raw.githubusercontent.com/daniterrazas01-source/Office-mind-ui/";
    private static final String[] VERSIONES = { CASA + "claude/magical-goodall-qerkqw/escaner/version.json", CASA + "HEAD/escaner/version.json" };
    private static final String ORIGEN = "https://app.sonda.invalid/";
    private static final int PIDE_BT = 1, PIDE_ARCHIVO = 2, PIDE_AVISOS = 3;
    private static volatile MainActivity actual;
    /** Botón "Desconectar" de la notificación. */
    static void soltar() { MainActivity a = actual; if (a != null) a.emitir("soltar", "true"); }

    private Visor web;
    private WebView impresora;
    private volatile Enlace enlace;
    private TextToSpeech voz;
    private ValueCallback<Uri[]> archivo;
    private boolean buscando;
    /** Sobrevive a que Android recree la pantalla: así se sabe por qué volvió a abrir. */
    private static String motivo = "arranque normal";
    private static int veces = 0;
    private String abrio;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        actual = this;
        abrio = veces++ == 0 ? "arranque normal" : motivo;
        motivo = "Android recreó la pantalla";
        IntentFilter f = new IntentFilter(BluetoothDevice.ACTION_ACL_CONNECTED);
        f.addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED);
        f.addAction(BluetoothAdapter.ACTION_STATE_CHANGED);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(antena, f, Context.RECEIVER_EXPORTED); else registerReceiver(antena, f);
        web = new Visor(this);
        web.setBackgroundColor(0xFF121D52);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false); // Que Android no cierre el visor por estar detrás.
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> f, FileChooserParams p) {
                if (archivo != null) archivo.onReceiveValue(null);
                archivo = f;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(i, PIDE_ARCHIVO); } catch (RuntimeException e) { archivo = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Puente(), "SondaNativa");
        setContentView(web);
        web.loadUrl(ORIGEN + "index.html");
        if (!permitido()) pedirPermiso();
    }
    @Override protected void onDestroy() {
        buscar(false);
        unregisterReceiver(antena);
        if (actual == this) actual = null;
        Servicio.mantener(this, false);
        Enlace e = enlace; enlace = null;
        if (e != null) e.cerrar(null);
        if (voz != null) voz.shutdown();
        web.destroy();
        super.onDestroy();
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.__atras ? __atras() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String r) { if (!"true".equals(r)) moveTaskToBack(true); }
        });
    }
    @Override protected void onActivityResult(int q, int r, Intent d) {
        super.onActivityResult(q, r, d);
        if (q == PIDE_ARCHIVO && archivo != null) { archivo.onReceiveValue(r == RESULT_OK && d != null && d.getData() != null ? new Uri[] { d.getData() } : null); archivo = null; }
    }

    // ── Los archivos de la app salen del APK; ninguna otra dirección se carga ──
    private final class Cliente extends WebViewClient {
        private final Map<String, String> tipos = new HashMap<>();
        Cliente() { tipos.put("html", "text/html"); tipos.put("js", "text/javascript"); tipos.put("css", "text/css"); tipos.put("json", "application/json"); tipos.put("woff2", "font/woff2"); }
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            String u = q.getUrl().toString();
            if (u.startsWith(ORIGEN)) {
                String ruta = q.getUrl().getPath().substring(1), ext = ruta.substring(ruta.lastIndexOf('.') + 1);
                try {
                    InputStream s = getAssets().open("app/" + ruta);
                    return new WebResourceResponse(tipos.containsKey(ext) ? tipos.get(ext) : "application/octet-stream", "woff2".equals(ext) ? null : "utf-8", s);
                } catch (IOException e) { /* no existe */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "No existe", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) { return !q.getUrl().toString().startsWith(ORIGEN); }
        @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { motivo = "el visor web se cerró, " + (d.didCrash() ? "tronó" : "faltó memoria"); recreate(); return true; }
    }
    /**
     * Con un escáner conectado, la página se sigue creyendo a la vista aunque esté abierta otra app o apagada la pantalla.
     * Si no, el navegador le frena los relojes (y a los 5 minutos la congela) y la lectura se corta.
     */
    private final class Visor extends WebView {
        private int real = View.VISIBLE;
        Visor(Context c) { super(c); }
        @Override protected void onWindowVisibilityChanged(int v) { real = v; alDia(); }
        void alDia() { super.onWindowVisibilityChanged(mantenido ? View.VISIBLE : real); }
    }
    private void emitir(final String tipo, final String json) {
        web.post(new Runnable() { @Override public void run() { web.evaluateJavascript("window.__sonda&&__sonda('" + tipo + "'," + json + ")", null); } });
    }

    @Override protected void onPause() { super.onPause(); emitir("sistema", "\"la app pasó a segundo plano\""); }
    @Override protected void onResume() { super.onResume(); emitir("sistema", "\"la app volvió al frente\""); }

    /** Lo que Android dice del radio: sirve para saber si se cayó el Bluetooth o solo la app. */
    private final BroadcastReceiver antena = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            String a = i.getAction(), t;
            if (BluetoothAdapter.ACTION_STATE_CHANGED.equals(a)) t = "Bluetooth del equipo, estado " + i.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1);
            else {
                BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                String n = null;
                try { n = d == null ? null : d.getName(); } catch (SecurityException e) { /* sin permiso */ }
                t = (BluetoothDevice.ACTION_ACL_CONNECTED.equals(a) ? "radio conectado con " : "radio DESCONECTADO de ") + n;
                int r = i.getIntExtra("android.bluetooth.device.extra.REASON", -1);
                if (r >= 0) t += ", razón " + r;
            }
            emitir("sistema", JSONObject.quote(t));
        }
    };

    // ── Permisos ──────────────────────────────────────────────────────
    private String[] permisos() {
        return Build.VERSION.SDK_INT >= 31 ? new String[] { Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN } : new String[] { Manifest.permission.ACCESS_FINE_LOCATION };
    }
    private boolean permitido() {
        if (Build.VERSION.SDK_INT < 31) return true; // El Bluetooth vinculado no necesita permiso; la ubicación solo se pide para buscar.
        return checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
    }
    private void pedirPermiso() { requestPermissions(permisos(), PIDE_BT); }
    @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) {
        if (q != PIDE_BT) return;
        emitir("permiso", String.valueOf(permitido()));
        if (!buscando) return;
        buscando = false;
        // Solo se reintenta si lo aceptó: volver a pedirlo aquí sería un ciclo sin fin.
        for (String x : permisos()) if (checkSelfPermission(x) != PackageManager.PERMISSION_GRANTED) { emitir("busqueda", "false"); return; }
        buscar(true);
    }

    // ── Búsqueda de escáneres ─────────────────────────────────────────
    private void hallado(BluetoothDevice d, boolean ble) {
        try {
            if (d == null || d.getName() == null) return;
            emitir("encontrado", new JSONObject().put("nombre", d.getName()).put("dir", d.getAddress()).put("ble", ble).toString());
        } catch (JSONException e) { throw new AssertionError(e); } catch (SecurityException e) { /* sin permiso */ }
    }
    private final BroadcastReceiver radio = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (BluetoothDevice.ACTION_FOUND.equals(i.getAction())) { BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE); if (d != null) hallado(d, d.getType() == BluetoothDevice.DEVICE_TYPE_LE); }
            else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(i.getAction())) { buscar(false); emitir("busqueda", "false"); }
        }
    };
    private final ScanCallback escucha = new ScanCallback() { @Override public void onScanResult(int t, ScanResult r) { if (r.getDevice().getType() != BluetoothDevice.DEVICE_TYPE_CLASSIC) hallado(r.getDevice(), true); } };

    private void buscar(boolean si) {
        BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
        if (a == null || si == buscando) return;
        if (si) for (String p : permisos()) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) { buscando = true; pedirPermiso(); return; }
        try {
            BluetoothLeScanner e = a.isEnabled() ? a.getBluetoothLeScanner() : null;
            if (si) {
                if (!a.isEnabled()) { emitir("busqueda", "false"); return; }
                IntentFilter f = new IntentFilter(BluetoothDevice.ACTION_FOUND);
                f.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
                if (Build.VERSION.SDK_INT >= 33) registerReceiver(radio, f, Context.RECEIVER_EXPORTED); else registerReceiver(radio, f);
                buscando = true;
                a.startDiscovery();
                if (e != null) e.startScan(escucha);
            } else {
                buscando = false;
                unregisterReceiver(radio);
                a.cancelDiscovery();
                if (e != null) e.stopScan(escucha);
            }
        } catch (SecurityException x) { buscando = false; } catch (IllegalArgumentException x) { /* el receptor no estaba registrado */ }
    }

    // ── Lo que la app web puede pedir ─────────────────────────────────
    private final class Puente {
        @JavascriptInterface public boolean permisoBt() { return permitido(); }
        @JavascriptInterface public String listaBt() {
            JSONArray l = new JSONArray();
            BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
            try {
                if (a != null && permitido()) for (BluetoothDevice d : a.getBondedDevices()) l.put(new JSONObject().put("nombre", d.getName()).put("dir", d.getAddress()).put("ble", d.getType() == BluetoothDevice.DEVICE_TYPE_LE));
            } catch (JSONException e) { throw new AssertionError(e); } catch (SecurityException e) { /* sin permiso */ }
            return l.toString();
        }
        @JavascriptInterface public void buscarBt(final boolean si) { enPantalla(new Runnable() { @Override public void run() { buscar(si); } }); }
        @JavascriptInterface public int codigoVersion() {
            try { return (int) getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode(); } catch (PackageManager.NameNotFoundException e) { throw new AssertionError(e); }
        }
        /** Lo único que la app baja de internet, y solo si el usuario toca el botón. La dirección es fija. */
        @JavascriptInterface public void pedirVersion() {
            new Thread(new Runnable() { @Override public void run() {
                String r = null;
                for (int k = 0; k < VERSIONES.length && r == null; k++) r = leerVersion(VERSIONES[k]);
                emitir("version", r == null ? "null" : r);
            } }).start();
        }
        @JavascriptInterface public String porQueAbrio() { return abrio + ", Android " + Build.VERSION.RELEASE + ", " + Build.MODEL; }
        @JavascriptInterface public String otrasApps() {
            JSONArray l = new JSONArray();
            for (String p : new String[] { "org.prowl.torque", "org.prowl.torquefree", "com.ovz.carscanner", "com.pnn.obdcardoctor", "com.pnn.obdcardoctor_full" }) {
                try { l.put(new JSONObject().put("paquete", p).put("nombre", getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(p, 0)).toString())); } catch (PackageManager.NameNotFoundException e) { /* no está */ } catch (JSONException e) { throw new AssertionError(e); }
            }
            return l.toString();
        }
        @JavascriptInterface public void ajustesApp(String p) { if (p.matches("[A-Za-z0-9._]+")) abre(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + p))); }
        @JavascriptInterface public void ajustesBt() { abre(new Intent(permitido() ? Settings.ACTION_BLUETOOTH_SETTINGS : Settings.ACTION_APPLICATION_DETAILS_SETTINGS, permitido() ? null : Uri.parse("package:" + getPackageName()))); }

        @JavascriptInterface public void conectar(final String tipo, final String dir) {
            desconectar();
            final Enlace[] e = new Enlace[1];
            Enlace.Oyente o = new Enlace.Oyente() {
                @Override public void conectado(String modo) { if (enlace == e[0]) emitir("conectado", JSONObject.quote(modo)); }
                @Override public void dato(String s) { if (enlace == e[0]) emitir("dato", JSONObject.quote(s)); }
                @Override public void cerrado(String m) { if (enlace == e[0]) { enlace = null; emitir("cerrado", JSONObject.quote(m == null ? "" : m)); } }
            };
            try {
                if (!"wifi".equals(tipo) && !permitido()) { enPantalla(new Runnable() { @Override public void run() { pedirPermiso(); } }); emitir("cerrado", JSONObject.quote("Falta el permiso de Bluetooth. Acéptalo e intenta de nuevo.")); return; }
                e[0] = Enlace.crear(MainActivity.this, tipo, dir, o);
                if (e[0] == null) { emitir("cerrado", JSONObject.quote("El Bluetooth está apagado. Enciéndelo e intenta de nuevo.")); return; }
                enlace = e[0];
                e[0].abrir();
            } catch (RuntimeException x) { enlace = null; emitir("cerrado", JSONObject.quote("La dirección del escáner no es válida.")); }
        }
        @JavascriptInterface public void desconectar() { Enlace e = enlace; enlace = null; if (e != null) e.cerrar(null); }
        @JavascriptInterface public void escribir(String s) { Enlace e = enlace; if (e != null) e.escribir(s); }

        @JavascriptInterface public void despierta(final boolean si) { enPantalla(new Runnable() { @Override public void run() { if (si) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); mantener(si); } }); }
        @JavascriptInterface public void colorBarra(final String c, final boolean claro) {
            enPantalla(new Runnable() { @Override public void run() {
                int x = Color.parseColor(c);
                getWindow().setStatusBarColor(x); getWindow().setNavigationBarColor(x);
                getWindow().getDecorView().setSystemUiVisibility(claro ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
            } });
        }
        @JavascriptInterface public void vibrar(int ms) { Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE); if (v != null) v.vibrate(VibrationEffect.createOneShot(Math.max(1, Math.min(2000, ms)), VibrationEffect.DEFAULT_AMPLITUDE)); }
        @JavascriptInterface public void hablar(final String t) {
            enPantalla(new Runnable() { @Override public void run() {
                if (voz != null) { voz.speak(t, TextToSpeech.QUEUE_ADD, null, "a"); return; }
                voz = new TextToSpeech(MainActivity.this, new TextToSpeech.OnInitListener() { @Override public void onInit(int s) { if (s == TextToSpeech.SUCCESS && voz != null) { voz.setLanguage(new Locale("es", "MX")); voz.speak(t, TextToSpeech.QUEUE_ADD, null, "a"); } } });
            } });
        }
        @JavascriptInterface public void abrirWeb(String u) { if (u.startsWith("https://")) abre(new Intent(Intent.ACTION_VIEW, Uri.parse(u))); }
        @JavascriptInterface public void compartir(String nombre, String tipo, String texto) {
            try {
                Uri u = Archivos.guardar(MainActivity.this, nombre, texto);
                Intent i = new Intent(Intent.ACTION_SEND).setType(tipo).putExtra(Intent.EXTRA_STREAM, u).putExtra(Intent.EXTRA_SUBJECT, nombre).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(android.content.ClipData.newRawUri(nombre, u));
                if ("text/plain".equals(tipo) && texto.length() < 50000) i.putExtra(Intent.EXTRA_TEXT, texto);
                abre(Intent.createChooser(i, nombre));
            } catch (IOException e) { emitir("error", JSONObject.quote("No se pudo crear el archivo.")); }
        }
        @JavascriptInterface public void imprimir(final String titulo, final String html) {
            enPantalla(new Runnable() { @Override public void run() {
                impresora = new WebView(MainActivity.this);
                impresora.setWebViewClient(new WebViewClient() {
                    @Override public void onPageFinished(WebView v, String u) { ((PrintManager) getSystemService(PRINT_SERVICE)).print(titulo, v.createPrintDocumentAdapter(titulo), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.NA_LETTER).build()); }
                });
                impresora.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            } });
        }
    }
    private static String leerVersion(String u) {
        java.net.HttpURLConnection c = null;
        try {
            c = (java.net.HttpURLConnection) new java.net.URL(u).openConnection();
            c.setConnectTimeout(8000); c.setReadTimeout(8000); c.setUseCaches(false);
            if (c.getResponseCode() != 200) return null;
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[4096];
            InputStream s = c.getInputStream();
            for (int n; (n = s.read(b)) > 0 && o.size() < 65536;) o.write(b, 0, n);
            return new JSONObject(o.toString("UTF-8")).toString();
        } catch (IOException e) { return null; /* sin internet */ } catch (JSONException e) { return null; /* no era lo esperado */ } finally { if (c != null) c.disconnect(); }
    }
    private boolean mantenido;
    private void mantener(boolean si) {
        if (si == mantenido) return;
        mantenido = si;
        web.alDia();
        Servicio.mantener(this, si);
        // La notificación es opcional: se pide una sola vez, la primera que hay algo conectado.
        android.content.SharedPreferences p = getPreferences(MODE_PRIVATE);
        if (si && Build.VERSION.SDK_INT >= 33 && !p.getBoolean("avisos", false) && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            p.edit().putBoolean("avisos", true).apply();
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, PIDE_AVISOS);
        }
    }
    private void enPantalla(Runnable r) { runOnUiThread(r); }
    private void abre(final Intent i) { enPantalla(new Runnable() { @Override public void run() { try { startActivity(i); } catch (android.content.ActivityNotFoundException e) { emitir("error", JSONObject.quote("No hay una app para abrir esto.")); } } }); }
}
