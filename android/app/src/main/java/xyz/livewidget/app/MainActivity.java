package xyz.livewidget.app;

import android.Manifest;
import android.app.PictureInPictureParams;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Rational;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * 灵境教具台 · Android 大屏壳
 *
 *  - 沉浸式横屏全屏（隐藏状态栏导航栏）
 *  - 运行时申请麦克风与相册权限
 *  - BridgeWebChromeClient 子类：自动放行 RESOURCE_AUDIO_CAPTURE，同时保留 <input type="file"> 能力
 *  - 注入 window.AndroidBridge：getRecentScreenshots() / enterMiniWindow()
 */
public class MainActivity extends BridgeActivity {

    private static final int REQ_PERMS = 1201;
    private static final int MAX_SHOT = 3;
    private static final int THUMB_MAX_EDGE = 480;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        enterImmersive();
        requestRuntimePermissions();
        setupWebViewBridge();
    }

    /* ── 沉浸式全屏：隐藏顶部状态栏，手势可临时唤出 ── */
    private void enterImmersive() {
        View decor = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = decor.getWindowInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            );
        }
    }

    /* ── 运行时权限：麦克风 + 相册（13+ / 14+ / 低版本分支） ── */
    private void requestRuntimePermissions() {
        List<String> need = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            need.add(Manifest.permission.RECORD_AUDIO);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_IMAGES) != PackageManager.PERMISSION_GRANTED) {
                need.add(Manifest.permission.READ_MEDIA_IMAGES);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                if (ContextCompat.checkSelfPermission(this, "android.permission.READ_MEDIA_VISUAL_USER_SELECTED") != PackageManager.PERMISSION_GRANTED) {
                    need.add("android.permission.READ_MEDIA_VISUAL_USER_SELECTED");
                }
            }
        } else if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            need.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        }
        if (!need.isEmpty()) {
            ActivityCompat.requestPermissions(this, need.toArray(new String[0]), REQ_PERMS);
        }
    }

    /* ── WebView：麦克风放行 + 原生桥接 ── */
    private void setupWebViewBridge() {
        if (bridge == null || bridge.getWebView() == null) return;

        android.webkit.WebSettings ws = bridge.getWebView().getSettings();
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        /* 高 DPI 大屏适配：按页面自身视口渲染，不把 1440 设计稿整体放大 */
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setTextZoom(100);

        /* 继承 BridgeWebChromeClient：既放行麦克风，又保留文件选择（严禁裸 new WebChromeClient()） */
        bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(bridge) {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                final String[] resources = request.getResources();
                boolean wantsAudio = false;
                for (String r : resources) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) {
                        wantsAudio = true;
                        break;
                    }
                }
                if (wantsAudio) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            request.grant(resources);
                        }
                    });
                    return;
                }
                super.onPermissionRequest(request);
            }
        });

        bridge.getWebView().addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
    }

    /* ── 原生桥接对象 ── */
    public class AndroidBridge {

        /** 最近 3 张系统截屏（无截屏时兜底最近 3 张相册图），字段与前端约定一致 */
        @JavascriptInterface
        public String getRecentScreenshots() {
            JSONArray out = new JSONArray();
            try {
                List<Shot> shots = queryShots(true);
                if (shots.size() < MAX_SHOT) {
                    List<Shot> fallback = queryShots(false);
                    for (Shot s : fallback) {
                        boolean dup = false;
                        for (Shot exist : shots) {
                            if (exist.id.equals(s.id)) { dup = true; break; }
                        }
                        if (!dup) shots.add(s);
                        if (shots.size() >= MAX_SHOT) break;
                    }
                }
                int n = Math.min(MAX_SHOT, shots.size());
                for (int i = 0; i < n; i++) {
                    Shot s = shots.get(i);
                    String dataUrl = toDataUrl(s.uri);
                    if (dataUrl == null) continue;
                    JSONObject o = new JSONObject();
                    o.put("id", s.id);
                    o.put("title", s.name);
                    o.put("name", s.name);
                    o.put("dataUrl", dataUrl);
                    out.put(o);
                }
            } catch (Throwable ignored) {
                /* 权限缺失/系统异常 → 返回空数组，前端自动回退演示样图 */
            }
            return out.toString();
        }

        /** 调用系统画中画（Android 8.0+），免悬浮窗权限 */
        @JavascriptInterface
        public void enterMiniWindow() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        try {
                            if (isInPictureInPictureMode()) return;
                            if (isFinishing() || isDestroyed()) return;
                            PictureInPictureParams params = new PictureInPictureParams.Builder()
                                .setAspectRatio(new Rational(16, 9))
                                .build();
                            enterPictureInPictureMode(params);
                        } catch (Throwable ignored) {
                            /* 不支持/被系统拒绝时静默，前端保留页内小窗 */
                        }
                    }
                }
            });
        }
    }

    private static class Shot {
        String id;
        String name;
        Uri uri;

        Shot(String id, String name, Uri uri) {
            this.id = id;
            this.name = name;
            this.uri = uri;
        }
    }

    /**
     * @param onlyScreenshots true：只取名称含 screenshot/截图 的图；false：全部最近图片
     */
    private List<Shot> queryShots(boolean onlyScreenshots) {
        List<Shot> list = new ArrayList<>();
        ContentResolver cr = getContentResolver();
        Uri base = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String[] projection = {
            MediaStore.Images.Media._ID,
            MediaStore.Images.Media.DISPLAY_NAME,
            MediaStore.Images.Media.DATE_ADDED
        };
        String selection = null;
        String[] args = null;
        if (onlyScreenshots) {
            selection = "LOWER(" + MediaStore.Images.Media.DISPLAY_NAME + ") LIKE ?";
            args = new String[]{"%screenshot%"};
        }
        String sort = MediaStore.Images.Media.DATE_ADDED + " DESC";

        Cursor cursor = null;
        try {
            cursor = cr.query(base, projection, selection, args, sort);
            if (cursor == null) return list;
            int idCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media._ID);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME);
            while (cursor.moveToNext() && list.size() < MAX_SHOT) {
                long id = cursor.getLong(idCol);
                String name = cursor.getString(nameCol);
                if (onlyScreenshots && name != null && !name.toLowerCase().contains("screenshot")) {
                    continue;
                }
                Uri uri = ContentUris.withAppendedId(base, id);
                list.add(new Shot(String.valueOf(id), name == null ? "系统截屏" : name, uri));
            }
        } catch (Throwable ignored) {
            /* 无权限或查询失败 */
        } finally {
            if (cursor != null) cursor.close();
        }
        return list;
    }

    /** 解码 → 等比缩到长边 480 → JPEG 82 → data:image/jpeg;base64,... */
    private String toDataUrl(Uri uri) {
        InputStream in = null;
        Bitmap bmp = null;
        try {
            in = getContentResolver().openInputStream(uri);
            if (in == null) return null;
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = 2;
            bmp = BitmapFactory.decodeStream(in, null, opts);
            in.close();
            in = null;
            if (bmp == null) return null;

            int w = bmp.getWidth();
            int h = bmp.getHeight();
            float scale = Math.min(1f, (float) THUMB_MAX_EDGE / Math.max(w, h));
            if (scale < 1f) {
                Bitmap scaled = Bitmap.createScaledBitmap(
                    bmp,
                    Math.max(1, Math.round(w * scale)),
                    Math.max(1, Math.round(h * scale)),
                    true
                );
                if (scaled != bmp) {
                    bmp.recycle();
                    bmp = scaled;
                }
            }

            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, 82, bos);
            String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Throwable e) {
            return null;
        } finally {
            if (bmp != null && !bmp.isRecycled()) bmp.recycle();
            try {
                if (in != null) in.close();
            } catch (Throwable ignored) {
            }
        }
    }
}
