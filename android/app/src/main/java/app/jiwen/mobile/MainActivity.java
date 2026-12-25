package app.jiwen.mobile;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.widget.FrameLayout;
import android.widget.ImageView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

import org.json.JSONObject;

import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int LIGHT_BACKGROUND = Color.rgb(244, 246, 252);
    private static final int DARK_BACKGROUND = Color.rgb(13, 20, 38);

    private FrameLayout nativeSplashView;
    private boolean nativeSplashHidden = false;
    private boolean jsBridgesAttached = false;
    private static final int CREATE_EXPORT_REQUEST = 601;
    private String pendingExportText;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        showNativeSplash();
        applyEdgeToEdge();
        prepareWebView();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyEdgeToEdge();
        prepareWebView();
    }

    private void applyEdgeToEdge() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            getWindow().setNavigationBarDividerColor(Color.TRANSPARENT);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }

        updateSystemBarIconStyle(isSystemDark());
    }

    private void prepareWebView() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }

        getBridge().getWebView().setVerticalScrollBarEnabled(false);
        getBridge().getWebView().setHorizontalScrollBarEnabled(false);
        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
        getBridge().getWebView().setBackgroundColor(Color.TRANSPARENT);
        if (!jsBridgesAttached) {
            jsBridgesAttached = true;
            getBridge().getWebView().addJavascriptInterface(new SystemBarsBridge(), "JiwenSystemBars");
            getBridge().getWebView().addJavascriptInterface(new NativeSplashBridge(), "JiwenNativeSplash");
            getBridge().getWebView().addJavascriptInterface(new FileExportBridge(), "JiwenFileExport");
        }
    }

    private void updateSystemBarIconStyle(boolean darkMode) {
        WindowInsetsControllerCompat controller =
            new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());

        controller.setAppearanceLightStatusBars(!darkMode);
        controller.setAppearanceLightNavigationBars(!darkMode);
    }

    private boolean isSystemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
    }

    private int dp(float value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    private void showNativeSplash() {
        if (nativeSplashView != null) {
            return;
        }

        boolean darkMode = isSystemDark();
        nativeSplashView = new FrameLayout(this);
        nativeSplashView.setClickable(true);
        nativeSplashView.setBackgroundColor(darkMode ? DARK_BACKGROUND : LIGHT_BACKGROUND);
        nativeSplashView.setAlpha(1f);

        ImageView brand = new ImageView(this);
        brand.setImageResource(darkMode
            ? R.drawable.native_splash_wordmark_dark
            : R.drawable.native_splash_wordmark_light);
        brand.setAdjustViewBounds(true);
        brand.setScaleType(ImageView.ScaleType.FIT_CENTER);

        nativeSplashView.addView(brand);

        nativeSplashView.post(() -> {
            int width = nativeSplashView.getWidth();
            int height = nativeSplashView.getHeight();
            int brandWidth = Math.min(Math.round(width * 0.52f), dp(280));
            int brandHeight = Math.round(brandWidth * 560f / 1400f);
            int top = Math.max(0, Math.round(height * 0.382f - brandHeight / 2f));

            FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(brandWidth, brandHeight);
            params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            params.topMargin = top;
            brand.setLayoutParams(params);
        });

        ViewGroup decor = (ViewGroup) getWindow().getDecorView();
        decor.addView(nativeSplashView, new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        nativeSplashView.postDelayed(this::hideNativeSplash, 4500);
    }

    private void hideNativeSplash() {
        if (nativeSplashHidden || nativeSplashView == null) {
            return;
        }

        nativeSplashHidden = true;
        nativeSplashView.animate()
            .alpha(0f)
            .setDuration(220)
            .setStartDelay(80)
            .setListener(new AnimatorListenerAdapter() {
                @Override
                public void onAnimationEnd(Animator animation) {
                    if (nativeSplashView == null) {
                        return;
                    }

                    ViewGroup parent = (ViewGroup) nativeSplashView.getParent();
                    if (parent != null) {
                        parent.removeView(nativeSplashView);
                    }
                    nativeSplashView = null;
                }
            })
            .start();
    }

    private class SystemBarsBridge {
        @JavascriptInterface
        public void setDarkMode(boolean darkMode) {
            runOnUiThread(() -> updateSystemBarIconStyle(darkMode));
        }
    }

    private class NativeSplashBridge {
        @JavascriptInterface
        public void hide() {
            runOnUiThread(() -> hideNativeSplash());
        }
    }

    public class FileExportBridge {
        @JavascriptInterface
        public void saveTextFile(String filename, String text, String mimeType) {
            runOnUiThread(() -> {
                String safeName = sanitizeExportFilename(filename);
                String safeMime = normalizeMimeType(mimeType);
                String safeText = text == null ? "" : text;
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        try {
                            writeExportToDownloads(safeName, safeText, safeMime);
                            dispatchExportResult(true, "文件已保存到「下载/几文」");
                            return;
                        } catch (Exception ignored) {
                            // Fall back to the system document picker below.
                        }
                    }
                    if (pendingExportText != null) {
                        dispatchExportResult(false, "请先完成当前导出");
                        return;
                    }
                    pendingExportText = safeText;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(safeMime);
                    intent.putExtra(Intent.EXTRA_TITLE, safeName);
                    startActivityForResult(intent, CREATE_EXPORT_REQUEST);
                } catch (Exception error) {
                    pendingExportText = null;
                    dispatchExportResult(false, "导出失败，请稍后重试");
                }
            });
        }

        @JavascriptInterface
        public void shareTextFile(String filename, String text, String mimeType) {
            runOnUiThread(() -> {
                try {
                    String safeName = sanitizeExportFilename(filename);
                    File file = writeExportToCache(safeName, text == null ? "" : text);
                    Uri uri = FileProvider.getUriForFile(
                        MainActivity.this,
                        getPackageName() + ".fileprovider",
                        file
                    );
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType(normalizeMimeType(mimeType));
                    intent.putExtra(Intent.EXTRA_STREAM, uri);
                    intent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(intent, "分享导出文件"));
                    dispatchExportResult(true, "已打开分享");
                } catch (Exception error) {
                    dispatchExportResult(false, "导出失败，请稍后重试");
                }
            });
        }
    }

    private String sanitizeExportFilename(String filename) {
        String clean = filename == null ? "" : filename.trim().replace('/', '_').replace('\\', '_');
        return clean.isEmpty() ? "jiwen-export.txt" : clean;
    }

    private void writeExportToDownloads(String filename, String text, String mimeType) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
        values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/几文");
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("无法创建下载文件");
        try (OutputStream output = getContentResolver().openOutputStream(uri, "wt")) {
            if (output == null) throw new IOException("无法打开下载文件");
            output.write(text.getBytes(StandardCharsets.UTF_8));
        } catch (Exception error) {
            getContentResolver().delete(uri, null, null);
            if (error instanceof IOException) throw (IOException) error;
            throw new IOException("无法写入下载文件", error);
        }
        ContentValues finished = new ContentValues();
        finished.put(MediaStore.Downloads.IS_PENDING, 0);
        getContentResolver().update(uri, finished, null, null);
    }

    private File writeExportToCache(String filename, String text) throws IOException {
        File directory = new File(getCacheDir(), "exports");
        if (!directory.exists() && !directory.mkdirs()) {
            throw new IOException("无法创建导出目录");
        }
        File file = new File(directory, filename);
        try (FileOutputStream output = new FileOutputStream(file)) {
            output.write(text.getBytes(StandardCharsets.UTF_8));
        }
        return file;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != CREATE_EXPORT_REQUEST) return;

        String text = pendingExportText;
        pendingExportText = null;
        if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
            dispatchExportResult(false, "已取消导出");
            return;
        }
        if (text == null) {
            dispatchExportResult(false, "导出中断，请重新导出");
            return;
        }
        try {
            try (OutputStream output = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (output == null) throw new IllegalStateException("Cannot open export file");
                output.write(text.getBytes(StandardCharsets.UTF_8));
            }
            dispatchExportResult(true, "文件已保存，请妥善保管");
        } catch (Exception error) {
            dispatchExportResult(false, "导出失败，请检查保存位置后重试");
        }
    }

    private void dispatchExportResult(boolean success, String message) {
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }

        String detail = "{\"success\":" + success + ",\"message\":" + JSONObject.quote(message) + "}";
        String script = "window.dispatchEvent(new CustomEvent('jiwen:export-result',{detail:" + detail + "}));";
        getBridge().getWebView().evaluateJavascript(script, null);
    }

    private String normalizeMimeType(String mimeType) {
        if (mimeType == null || mimeType.trim().isEmpty()) {
            return "text/plain";
        }

        return mimeType.split(";")[0].trim();
    }

}
