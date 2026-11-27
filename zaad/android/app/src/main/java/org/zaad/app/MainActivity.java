package org.zaad.app;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Map;
import java.util.HashMap;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final Map<String, String> ASSETS = new HashMap<>();
    static {
        ASSETS.put("DATA-LICENSES.txt", "text/plain");
        ASSETS.put("adhan.mp3", "audio/mpeg");
        ASSETS.put("tafseer.js", "text/javascript");
        ASSETS.put("index.html", "text/html");
        ASSETS.put("style.css", "text/css");
        ASSETS.put("app.js", "text/javascript");
        ASSETS.put("sw.js", "text/javascript");
        ASSETS.put("hero.webp", "image/webp");
        ASSETS.put("icon-192.png", "image/png");
        ASSETS.put("icon-512.png", "image/png");
        ASSETS.put("manifest.webmanifest", "application/manifest+json");
        ASSETS.put("LICENSE.txt", "text/plain");
        ASSETS.put("ADHAN-LICENSE.txt", "text/plain");
    }
    private WebView web;
    private static final String ORIGIN = "https://" + HOST;
    private GeolocationPermissions.Callback pendingLocation;
    private boolean tv;

    final class Bridge {
        @JavascriptInterface
        public void schedule(String events) {
            PrayerAlarm.replaceSchedule(MainActivity.this, events);
        }

        @JavascriptInterface
        public void requestNotifications() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 &&
                        checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
                }
            });
        }
    }

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        boolean debug = (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(debug);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        tv = getPackageManager().hasSystemFeature(PackageManager.FEATURE_LEANBACK);
        web.addJavascriptInterface(new Bridge(), "ZaadNative");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!ORIGIN.equals(origin)) {
                    callback.invoke(origin, false, false);
                } else if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                } else {
                    pendingLocation = callback;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
                }
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (tv && url.startsWith(ORIGIN + "/")) {
                    view.evaluateJavascript("document.body.classList.add('tv')", null);
                }
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) && "cdn.mp3quran.net".equals(url.getHost()) &&
                        url.getPath() != null && url.getPath().matches("/audio/[a-z0-9-]+/r[0-9]+/[0-9]{3}\\.mp3")) return null;
                // Error reports go to the ZAAD Worker, which relays them to the project's email.
                if ("https".equals(url.getScheme()) && "zaad-private-preview.vipkash13.workers.dev".equals(url.getHost()) &&
                        "/api/report".equals(url.getPath())) return null;
                String name = url.getLastPathSegment();
                String path = url.getPath();
                if (HOST.equals(url.getHost()) && path != null && path.matches("/data/[a-z0-9-]+\\.json")) {
                    try {
                        return new WebResourceResponse("application/json", "UTF-8", getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {
                        // Falls through to the 404 below.
                    }
                }
                if (HOST.equals(url.getHost()) && name != null && ASSETS.containsKey(name)) {
                    try {
                        return new WebResourceResponse(ASSETS.get(name), "UTF-8", getAssets().open(name));
                    } catch (IOException ignored) {
                        // The response below also covers missing packaged assets.
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (HOST.equals(url.getHost())) return false;
                if (request.isForMainFrame() && "https".equals(url.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (ActivityNotFoundException ignored) {
                        Toast.makeText(MainActivity.this, "لا يوجد متصفح لفتح المصدر", Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }
        });
        setContentView(web);
        web.requestFocus();
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(request, permissions, grants);
        if (request == 1 && pendingLocation != null) {
            pendingLocation.invoke(ORIGIN, grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED, false);
            pendingLocation = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
