package com.paraspara.diksha;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Paraspara Dīkṣā - StudyAI on Android.
 *
 * The study experience itself is the Next.js app served by the user's StudyAI
 * server; this activity is the native shell around it: WebView, file uploads,
 * back navigation, a recoverable "server unreachable" screen, and a JS bridge
 * (window.ParasparaNative) backed by the C++ SM-2/scoring core.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "paraspara";
    private static final String KEY_URL = "server_url";
    private static final String KEY_URL_VERSION = "server_url_version";
    private static final int URL_VERSION = 2;
    private static final int REQ_FILE = 1001;

    private static final int BG = 0xFF0B0E12;
    private static final int PANEL_BG = 0xFF151B24;
    private static final int TEXT = 0xFFE9EEF5;
    private static final int MUTED = 0xFF9AA7B6;
    private static final int GOLD = 0xFFD8B45A;

    private FrameLayout root;
    private WebView web;
    private ProgressBar progress;
    private LinearLayout errorPanel;
    private EditText urlField;
    private ValueCallback<Uri[]> pendingFiles;
    private String serverUrl;
    private boolean lastLoadFailed;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window w = getWindow();
        w.setStatusBarColor(BG);
        w.setNavigationBarColor(BG);

        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        // Older builds saved a LAN-only address. Move those installs to the online app once;
        // anything typed afterwards is kept.
        if (prefs.getInt(KEY_URL_VERSION, 1) < URL_VERSION) {
            prefs.edit().remove(KEY_URL).putInt(KEY_URL_VERSION, URL_VERSION).apply();
        }
        serverUrl = prefs.getString(KEY_URL, defaultServerUrl());

        buildUi();
        load(serverUrl);
    }

    private String defaultServerUrl() {
        boolean emulator = Build.FINGERPRINT != null
                && (Build.FINGERPRINT.contains("generic") || Build.FINGERPRINT.contains("emulator") || Build.MODEL.contains("Emulator"));
        // The web app is deployed on Vercel, so a real phone works on any network
        // (Wi-Fi or mobile data) with no setup. The emulator still uses the host loopback.
        return emulator ? "http://10.0.2.2:3000" : "https://yathish-ai.vercel.app";
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private void buildUi() {
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);

        web = new WebView(this);
        web.setBackgroundColor(BG);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= 21) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }
        CookieManager.getInstance().setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= 19) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        web.addJavascriptInterface(new Bridge(), "ParasparaNative");

        // Exports (PDF, CSV, JSON) and file links go through Android's DownloadManager,
        // with the session cookie attached, so they land in Downloads and can be opened.
        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                try {
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    request.setMimeType(mimeType);
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null) {
                        request.addRequestHeader("Cookie", cookies);
                    }
                    if (userAgent != null) {
                        request.addRequestHeader("User-Agent", userAgent);
                    }
                    request.setTitle(fileName);
                    request.setDescription("StudyAI download");
                    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    request.allowScanningByMediaScanner();
                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    dm.enqueue(request);
                    Toast.makeText(getApplicationContext(), "Downloading " + fileName, Toast.LENGTH_SHORT).show();
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {
                    }
                }
            }
        });

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme();
                if (scheme.startsWith("http")) {
                    String host = uri.getHost();
                    String serverHost = Uri.parse(serverUrl).getHost();
                    if (host != null && host.equals(serverHost)) {
                        return false; // stay inside the app
                    }
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
                // A failed load still fires onPageFinished with the browser error page.
                // Keep the retry panel on top in that case instead of hiding it.
                if (lastLoadFailed) {
                    showError();
                } else {
                    errorPanel.setVisibility(View.GONE);
                    injectFlags();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    lastLoadFailed = true;
                    showError();
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress < 100 ? View.VISIBLE : View.GONE);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingFiles != null) {
                    pendingFiles.onReceiveValue(null);
                }
                pendingFiles = callback;
                try {
                    Intent intent = params.createIntent();
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(intent, REQ_FILE);
                } catch (Exception e) {
                    pendingFiles = null;
                    return false;
                }
                return true;
            }
        });

        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setVisibility(View.GONE);
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP);
        root.addView(progress, progressParams);

        errorPanel = buildErrorPanel();
        errorPanel.setVisibility(View.GONE);
        root.addView(errorPanel, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
    }

    private LinearLayout buildErrorPanel() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setBackgroundColor(BG);
        panel.setPadding(dp(28), dp(36), dp(28), dp(36));

        TextView crest = new TextView(this);
        crest.setText("Paraspara Dīkṣā");
        crest.setTextColor(TEXT);
        crest.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        crest.setTypeface(Typeface.create("serif", Typeface.BOLD));
        crest.setGravity(Gravity.CENTER);
        panel.addView(crest, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView title = new TextView(this);
        title.setText(R.string.offline_title);
        title.setTextColor(GOLD);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        titleParams.topMargin = dp(18);
        panel.addView(title, titleParams);

        TextView hint = new TextView(this);
        hint.setText(R.string.server_hint);
        hint.setTextColor(MUTED);
        hint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        hint.setGravity(Gravity.CENTER);
        hint.setLineSpacing(dp(3), 1f);
        LinearLayout.LayoutParams hintParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hintParams.topMargin = dp(10);
        panel.addView(hint, hintParams);

        urlField = new EditText(this);
        urlField.setSingleLine(true);
        urlField.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlField.setText(serverUrl);
        urlField.setTextColor(TEXT);
        urlField.setHintTextColor(MUTED);
        urlField.setBackgroundColor(PANEL_BG);
        urlField.setPadding(dp(14), dp(12), dp(14), dp(12));
        urlField.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        LinearLayout.LayoutParams fieldParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        fieldParams.topMargin = dp(18);
        panel.addView(urlField, fieldParams);

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        buttons.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams buttonsParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        buttonsParams.topMargin = dp(16);

        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setAllCaps(false);
        retry.setTextColor(0xFF10141A);
        retry.setBackgroundColor(GOLD);
        retry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                String typed = urlField.getText().toString().trim();
                if (!typed.startsWith("http://") && !typed.startsWith("https://")) {
                    boolean local = typed.matches("^(\\d{1,3}\\.){3}\\d{1,3}(:\\d+)?(/.*)?$")
                            || typed.startsWith("localhost")
                            || typed.matches("^[^/]+:\\d+(/.*)?$");
                    typed = (local ? "http://" : "https://") + typed;
                }
                final String target = typed;
                serverUrl = target;
                getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                        .putString(KEY_URL, target)
                        .putInt(KEY_URL_VERSION, URL_VERSION)
                        .apply();
                load(target);
            }
        });
        LinearLayout.LayoutParams retryParams = new LinearLayout.LayoutParams(0,
                dp(48), 1f);
        retryParams.rightMargin = dp(8);
        buttons.addView(retry, retryParams);

        Button browser = new Button(this);
        browser.setText(R.string.open_browser);
        browser.setAllCaps(false);
        browser.setTextColor(GOLD);
        browser.setBackgroundColor(PANEL_BG);
        browser.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(serverUrl)));
                } catch (Exception ignored) {
                }
            }
        });
        buttons.addView(browser, new LinearLayout.LayoutParams(0, dp(48), 1f));

        panel.addView(buttons, buttonsParams);

        TextView core = new TextView(this);
        core.setText("Study core: " + NativeCore.safeVersion());
        core.setTextColor(MUTED);
        core.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        core.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams coreParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        coreParams.topMargin = dp(26);
        panel.addView(core, coreParams);

        return panel;
    }

    private void load(String url) {
        lastLoadFailed = false;
        errorPanel.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        progress.setProgress(0);
        web.loadUrl(url);
    }

    private void showError() {
        progress.setVisibility(View.GONE);
        urlField.setText(serverUrl);
        errorPanel.setVisibility(View.VISIBLE);
    }

    private void injectFlags() {
        String js = "window.__PARASPARA_NATIVE__={platform:'android',version:'"
                + NativeCore.safeVersion().replace("'", "")
                + "',native:" + (NativeCore.isNative() ? "true" : "false")
                + ",abi:'" + (Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "unknown") + "'};";
        try {
            web.evaluateJavascript(js, null);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            if (pendingFiles != null) {
                Uri[] results = null;
                if (resultCode == Activity.RESULT_OK && data != null) {
                    if (data.getClipData() != null) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    }
                }
                pendingFiles.onReceiveValue(results);
                pendingFiles = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (errorPanel.getVisibility() == View.VISIBLE) {
            if (web.canGoBack()) {
                web.goBack();
            } else {
                super.onBackPressed();
            }
            return;
        }
        if (web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }

    /** Exposed to the web app as window.ParasparaNative. */
    private class Bridge {

        @JavascriptInterface
        public String platform() {
            return "android";
        }

        @JavascriptInterface
        public String version() {
            return NativeCore.safeVersion();
        }

        @JavascriptInterface
        public String abi() {
            return Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "unknown";
        }

        @JavascriptInterface
        public String sm2(double ease, double interval, int reps, int rating) {
            double[] out = NativeCore.safeSm2(ease, interval, reps, rating);
            return "{\"ease\":" + out[0] + ",\"interval\":" + out[1] + ",\"reps\":" + (int) out[2] + "}";
        }
    }
}
