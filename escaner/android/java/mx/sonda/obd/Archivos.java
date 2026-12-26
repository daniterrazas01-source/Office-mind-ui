package mx.sonda.obd;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

/** Presta a otras apps los archivos que el usuario decide compartir, y nada más. */
public class Archivos extends ContentProvider {
    static File carpeta(Context c) { File d = new File(c.getCacheDir(), "compartir"); d.mkdirs(); return d; }

    static Uri guardar(Context c, String nombre, String texto) throws IOException {
        String limpio = nombre.replaceAll("[^\\p{L}\\p{N} ._-]", "_");
        FileOutputStream o = new FileOutputStream(new File(carpeta(c), limpio));
        try { o.write(texto.getBytes("UTF-8")); } finally { o.close(); }
        return new Uri.Builder().scheme("content").authority("mx.sonda.obd.archivos").appendPath(limpio).build();
    }
    private File de(Uri u) throws FileNotFoundException {
        File f = new File(carpeta(getContext()), new File(String.valueOf(u.getLastPathSegment())).getName());
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException { return ParcelFileDescriptor.open(de(u), ParcelFileDescriptor.MODE_READ_ONLY); }
    @Override public Cursor query(Uri u, String[] cols, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE });
        try { File f = de(u); c.addRow(new Object[] { f.getName(), f.length() }); } catch (FileNotFoundException e) { /* vacío */ }
        return c;
    }
    @Override public String getType(Uri u) { return String.valueOf(u.getLastPathSegment()).endsWith(".csv") ? "text/csv" : "text/plain"; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
