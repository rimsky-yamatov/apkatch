package dev.apkatch.runtime;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Vibrator;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Hosts the Scratch player (assets/www) in a WebView. Everything is configured by assets/config.json. */
public class MainActivity extends Activity {
    private static final String TAG = "apkatch";
    private static final String HOST = "appassets.androidplatform.net";
    private static final int REQ_PERMS = 41;

    private WebView web;
    private JSONObject cfg = new JSONObject();
    private PermissionRequest pendingWebPerm;
    private boolean fullscreen;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        try {
            InputStream in = getAssets().open("config.json");
            byte[] buf = new byte[in.available()];
            int n = 0; while (n < buf.length) { int r = in.read(buf, n, buf.length - n); if (r < 0) break; n += r; }
            in.close();
            cfg = new JSONObject(new String(buf, 0, n, "UTF-8"));
        } catch (Exception e) { Log.w(TAG, "no config", e); }

        fullscreen = cfg.optBoolean("fullscreen", true);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        if (fullscreen) getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        if (cfg.optBoolean("keepScreenOn", true)) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        int bg = parseColor(cfg.optString("background", "#000000"));
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(bg));

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(bg);
        web = new WebView(this);
        web.setBackgroundColor(bg);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        if (cfg.optBoolean("debug", false) && Build.VERSION.SDK_INT >= 19) WebView.setWebContentsDebuggingEnabled(true);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);
        web.addJavascriptInterface(new Bridge(), "ApkatchNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                return serve(req.getUrl());
            }
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return !HOST.equals(android.net.Uri.parse(url).getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d(TAG, m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
            @Override
            public void onPermissionRequest(final PermissionRequest r) {
                runOnUiThread(new Runnable() { public void run() { handleWebPermission(r); } });
            }
        });
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private static int parseColor(String c) {
        try { return Color.parseColor(c); } catch (Exception e) { return Color.BLACK; }
    }

    private WebResourceResponse serve(android.net.Uri uri) {
        if (!HOST.equals(uri.getHost())) return null; // real network (if INTERNET permission is granted)
        String path = uri.getPath();
        if (path == null || path.equals("/")) path = "/index.html";
        path = path.substring(1);
        if (path.contains("..")) return notFound();
        try {
            InputStream in = getAssets().open("www/" + path);
            Map<String, String> h = new HashMap<String, String>();
            h.put("Access-Control-Allow-Origin", "*");
            h.put("Cache-Control", "no-store");
            return new WebResourceResponse(mime(path), "UTF-8", 200, "OK", h, in);
        } catch (Exception e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mime(String p) {
        p = p.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    // ---- runtime permissions for microphone / camera (Scratch loudness & video sensing) ----
    private void handleWebPermission(PermissionRequest r) {
        List<String> need = new ArrayList<String>();
        for (String res : r.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) need.add(Manifest.permission.RECORD_AUDIO);
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) need.add(Manifest.permission.CAMERA);
        }
        if (need.isEmpty()) { r.deny(); return; }
        List<String> missing = new ArrayList<String>();
        for (String p : need) if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (missing.isEmpty()) { r.grant(r.getResources()); return; }
        pendingWebPerm = r;
        requestPermissions(missing.toArray(new String[0]), REQ_PERMS);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code != REQ_PERMS || pendingWebPerm == null) return;
        boolean ok = res.length > 0;
        for (int r : res) if (r != PackageManager.PERMISSION_GRANTED) ok = false;
        if (ok) pendingWebPerm.grant(pendingWebPerm.getResources()); else pendingWebPerm.deny();
        pendingWebPerm = null;
    }

    // ---- back button ----
    @Override
    public void onBackPressed() {
        String mode = cfg.optString("backButton", "confirm");
        if ("ignore".equals(mode)) return;
        if ("exit".equals(mode)) { finish(); return; }
        if ("escape".equals(mode)) { web.evaluateJavascript("window.__apkatchKey&&window.__apkatchKey('Escape')", null); return; }
        new AlertDialog.Builder(this)
            .setMessage(cfg.optString("exitMessage", "Exit?"))
            .setPositiveButton(android.R.string.ok, new DialogInterface.OnClickListener() {
                public void onClick(DialogInterface d, int w) { finish(); } })
            .setNegativeButton(android.R.string.cancel, null)
            .show();
    }

    // ---- immersive mode ----
    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus && fullscreen && Build.VERSION.SDK_INT >= 19) {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); web.evaluateJavascript("window.__apkatchPause&&window.__apkatchPause(true)", null); }
    @Override protected void onResume() { super.onResume(); web.onResume(); web.evaluateJavascript("window.__apkatchPause&&window.__apkatchPause(false)", null); }
    @Override protected void onDestroy() { if (web != null) { web.destroy(); web = null; } super.onDestroy(); }

    /** Exposed to the player as window.ApkatchNative */
    public class Bridge {
        @JavascriptInterface public void exit() { runOnUiThread(new Runnable() { public void run() { finish(); } }); }
        @JavascriptInterface public void toast(final String m) { runOnUiThread(new Runnable() { public void run() { Toast.makeText(MainActivity.this, m, Toast.LENGTH_SHORT).show(); } }); }
        @JavascriptInterface public void vibrate(long ms) {
            try { Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE); if (v != null) v.vibrate(Math.max(1, Math.min(ms, 2000))); } catch (Throwable t) { }
        }
    }
}
