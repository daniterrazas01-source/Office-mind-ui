package mx.sonda.obd;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.Manifest;
import android.app.Notification;
import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.content.Intent;
import android.os.Looper;
import android.view.View;
import android.webkit.WebView;
import java.lang.reflect.Method;
import java.net.InetSocketAddress;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowPowerManager;
import org.robolectric.shadows.ShadowWebView;

/** La cáscara de Android con las clases verdaderas del sistema: que no truene al abrir, conectar, irse al fondo ni cerrarse. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {34, 35})
public class VidaTest {
    ActivityController<MainActivity> c; MainActivity a; WebView web; Object puente;

    @Before public void abre() throws Exception {
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN);
        c = Robolectric.buildActivity(MainActivity.class).setup();
        a = c.get();
        web = (WebView) ((android.view.ViewGroup) a.findViewById(android.R.id.content)).getChildAt(0);
        puente = shadowOf(web).getJavascriptInterface("SondaNativa");
        assertNotNull("sin puente", puente);
    }
    Object pide(String m, Object... x) throws Exception {
        for (Method k : puente.getClass().getDeclaredMethods()) if (k.getName().equals(m) && k.getParameterCount() == x.length) { k.setAccessible(true); Object r = k.invoke(puente, x); shadowOf(Looper.getMainLooper()).idle(); return r; }
        throw new AssertionError("no existe " + m);
    }
    String ultimo() { return shadowOf(web).getLastEvaluatedJavascript(); }

    @Test public void abreLaPaginaYContestaLoBasico() throws Exception {
        assertEquals("https://app.sonda.invalid/index.html", shadowOf(web).getLastLoadedUrl());
        assertTrue(((String) pide("porQueAbrio")).contains("Android 1"));
        assertEquals("[]", pide("otrasApps"));
        assertTrue((Boolean) pide("permisoBt"));
        System.out.println("version " + pide("codigoVersion"));
        c.pause(); shadowOf(Looper.getMainLooper()).idle(); assertTrue(ultimo(), ultimo().contains("segundo plano"));
        c.resume(); c.pause().stop().destroy();
    }

    @Test public void conectadoSigueVivoEnSegundoPlano() throws Exception {
        pide("despierta", true);
        Intent i = shadowOf(RuntimeEnvironment.getApplication()).getNextStartedService();
        assertEquals("mx.sonda.obd.Servicio", i.getComponent().getClassName());
        ServiceController<Servicio> s = Robolectric.buildService(Servicio.class, i).create().startCommand(0, 1);
        Notification n = shadowOf((Service) s.get()).getLastForegroundNotification();
        assertNotNull("sin notificación", n); assertNotNull("sin icono", n.getSmallIcon());
        assertEquals("Desconectar", n.actions[0].title.toString());
        assertTrue("no retiene el procesador", ShadowPowerManager.getLatestWakeLock().isHeld());
        // Se abre otra app: la página se tiene que seguir creyendo a la vista.
        c.pause().stop();
        web.dispatchWindowVisibilityChanged(View.GONE);
        web.dispatchWindowVisibilityChanged(View.VISIBLE);
        // Botón de la notificación.
        n.actions[0].actionIntent.send(); shadowOf(Looper.getMainLooper()).idle();
        Intent x = shadowOf(RuntimeEnvironment.getApplication()).getNextStartedService();
        assertEquals("mx.sonda.obd.SOLTAR", x.getAction());
        s.withIntent(x).startCommand(0, 2); shadowOf(Looper.getMainLooper()).idle();
        assertTrue(ultimo(), ultimo().contains("'soltar'"));
        assertTrue(shadowOf((Service) s.get()).isStoppedBySelf());
        s.destroy();
        assertFalse(ShadowPowerManager.getLatestWakeLock().isHeld());
        pide("despierta", false);
        assertNotNull(shadowOf(RuntimeEnvironment.getApplication()).getNextStoppedService());
        c.destroy();
    }

    @Test public void cerrarlaDeslizandoNoTruena() throws Exception {
        pide("despierta", true);
        ServiceController<Servicio> s = Robolectric.buildService(Servicio.class, shadowOf(RuntimeEnvironment.getApplication()).getNextStartedService()).create().startCommand(0, 1);
        s.get().onTaskRemoved(null);
        c.pause().stop().destroy();
        shadowOf(Looper.getMainLooper()).idle();
        s.get().onTaskRemoved(null); shadowOf(Looper.getMainLooper()).idle();
        s.destroy();
    }

    @Test public void sinPermisoDeNotificacionesTambienFunciona() throws Exception {
        shadowOf(RuntimeEnvironment.getApplication()).denyPermissions(Manifest.permission.POST_NOTIFICATIONS);
        pide("despierta", true); pide("despierta", true); pide("despierta", false); pide("despierta", true);
        a.onRequestPermissionsResult(3, new String[0], new int[0]);
    }

    @Test public void bluetoothDeIdaYVuelta() throws Exception {
        BluetoothAdapter ad = BluetoothAdapter.getDefaultAdapter();
        shadowOf(ad).setEnabled(true);
        BluetoothDevice d = ad.getRemoteDevice("00:11:22:33:44:55");
        shadowOf(d).setName("OBDII"); shadowOf(d).setBondState(BluetoothDevice.BOND_BONDED);
        shadowOf(ad).setBondedDevices(java.util.Collections.singleton(d));
        assertTrue(((String) pide("listaBt")).contains("OBDII"));
        pide("conectar", "bt", "00:11:22:33:44:55");
        espera("'conectado'");
        pide("escribir", "ATZ\r");
        Object en = leeEnlace(); // el socket de mentira
        java.lang.reflect.Field f = campo(en.getClass(), "s"); android.bluetooth.BluetoothSocket so = (android.bluetooth.BluetoothSocket) f.get(en);
        byte[] q = new byte[4]; assertEquals(4, shadowOf(so).getOutputStreamSink().read(q)); assertEquals("ATZ\r", new String(q));
        shadowOf(so).getInputStreamFeeder().write("ELM327 v2.1\r\r>".getBytes()); shadowOf(so).getInputStreamFeeder().flush();
        espera("ELM327 v2.1");
        shadowOf(so).getInputStreamFeeder().close();
        espera("'cerrado'");
        pide("desconectar");
        c.pause().stop().destroy();
    }
    @Test public void bluetoothApagadoLoDiceYNoTruena() throws Exception {
        shadowOf(BluetoothAdapter.getDefaultAdapter()).setEnabled(false);
        pide("conectar", "bt", "00:11:22:33:44:55"); espera("El Bluetooth está apagado");
        pide("conectar", "bt", "esto no es una dirección"); espera("'cerrado'");
        pide("escribir", "ATZ\r"); pide("desconectar");
    }
    @Test public void siElVisorSeCierraVuelveAAbrir() throws Exception {
        pide("despierta", true);
        a.onBackPressed(); shadowOf(Looper.getMainLooper()).idle();
        c.recreate();
        assertEquals("https://app.sonda.invalid/index.html", shadowOf((WebView) ((android.view.ViewGroup) c.get().findViewById(android.R.id.content)).getChildAt(0)).getLastLoadedUrl());
    }
    Object leeEnlace() throws Exception { return campo(MainActivity.class, "enlace").get(a); }
    static java.lang.reflect.Field campo(Class<?> k, String n) throws Exception { for (; k != null; k = k.getSuperclass()) try { java.lang.reflect.Field f = k.getDeclaredField(n); f.setAccessible(true); return f; } catch (NoSuchFieldException e) { /* arriba */ } throw new AssertionError(n); }
    void espera(String t) throws Exception {
        for (int i = 0; i < 100; i++) { shadowOf(Looper.getMainLooper()).idle(); if (ultimo() != null && ultimo().contains(t)) return; Thread.sleep(50); }
        fail("no llegó " + t + "; lo último fue " + ultimo());
    }

    @Test public void versionNueva() throws Exception {
        com.sun.net.httpserver.HttpServer s = com.sun.net.httpserver.HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        byte[] b = "{\"codigo\": 9, \"version\": \"1.9\"}".getBytes();
        s.createContext("/bien", x -> { x.sendResponseHeaders(200, b.length); x.getResponseBody().write(b); x.close(); });
        s.createContext("/mal", x -> { x.sendResponseHeaders(200, 4); x.getResponseBody().write("hola".getBytes()); x.close(); });
        s.start();
        Method m = MainActivity.class.getDeclaredMethod("leerVersion", String.class); m.setAccessible(true);
        String u = "http://127.0.0.1:" + s.getAddress().getPort();
        assertTrue(((String) m.invoke(null, u + "/bien")).contains("1.9"));
        assertNull(m.invoke(null, u + "/mal")); assertNull(m.invoke(null, u + "/nada")); assertNull(m.invoke(null, "http://127.0.0.1:1/x"));
        s.stop(0);
    }
}
