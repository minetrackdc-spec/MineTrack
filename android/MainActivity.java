package com.minetrackdc.minetrack;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

public final class MainActivity extends Activity {
    private static final String HOST = "project-encua.vercel.app";
    private static final String HOME = "https://" + HOST + "/";
    private static final int PICK_FILES = 1;
    private WebView page;
    private ValueCallback<Uri[]> fileSelection;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        page = new WebView(this);
        page.setBackgroundColor(Color.WHITE);
        page.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        WebSettings settings = page.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);
        page.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) && HOST.equalsIgnoreCase(url.getHost()) && url.getPort() == -1) return false;
                if (request.hasGesture() && ("https".equals(url.getScheme()) || "mailto".equals(url.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (ActivityNotFoundException ignored) {
                        Toast.makeText(MainActivity.this, "Aucune application disponible pour ce lien.", Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> selection, FileChooserParams params) {
                if (fileSelection != null) fileSelection.onReceiveValue(null);
                fileSelection = selection;
                try {
                    startActivityForResult(params.createIntent(), PICK_FILES);
                    return true;
                } catch (ActivityNotFoundException ignored) {
                    fileSelection = null;
                    Toast.makeText(MainActivity.this, "Sélecteur de fichiers indisponible.", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });
        setContentView(page);
        if (state == null || page.restoreState(state) == null) page.loadUrl(HOME);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILES && fileSelection != null) {
            ValueCallback<Uri[]> selection = fileSelection;
            fileSelection = null;
            selection.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        }
    }

    @Override
    public void onBackPressed() {
        if (page.canGoBack()) page.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        page.saveState(state);
        super.onSaveInstanceState(state);
    }
}
