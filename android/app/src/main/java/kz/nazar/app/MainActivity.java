package kz.nazar.app;

import android.app.DownloadManager;
import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class MainActivity extends BridgeActivity {

    private static final String TTS_FINAL_ID = "nazar-tts-final";
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                ttsReady = true;
                tts.setSpeechRate(0.95f);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {}

                    @Override
                    public void onDone(String utteranceId) {
                        if (TTS_FINAL_ID.equals(utteranceId)) {
                            notifyTtsEnded();
                        }
                    }

                    @Override
                    public void onError(String utteranceId) {
                        notifyTtsEnded();
                    }
                });
            }
        });

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            webView.addJavascriptInterface(new NazarNativeBridge(), "NazarNative");
            webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
                try {
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null && !cookies.isEmpty()) {
                        req.addRequestHeader("Cookie", cookies);
                    }
                    if (userAgent != null && !userAgent.isEmpty()) {
                        req.addRequestHeader("User-Agent", userAgent);
                    }
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    req.setTitle(fileName);
                    req.setDescription("Nazar");
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    boolean isKazakh = isKazakhUi(cookies);
                    if (dm != null) {
                        dm.enqueue(req);
                        String msg = isKazakh ? ("Файл сақталуда: " + fileName) : ("Сохранение файла: " + fileName);
                        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    String cookies = CookieManager.getInstance().getCookie(url);
                    String err = isKazakhUi(cookies) ? "Файлды жүктеу мүмкін болмады" : "Не удалось скачать файл";
                    Toast.makeText(this, err, Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    private static boolean isKazakhUi(String cookies) {
        if (cookies != null) {
            for (String part : cookies.split(";")) {
                String trimmed = part.trim();
                if (trimmed.equals("nazar_lang=kk")) return true;
                if (trimmed.equals("nazar_lang=ru")) return false;
            }
        }
        return "kk".equalsIgnoreCase(Locale.getDefault().getLanguage());
    }

    private void notifyTtsEnded() {
        runOnUiThread(() -> {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('nazar:tts-end'))", null);
            }
        });
    }

    private static List<String> chunkText(String input, int maxLen) {
        List<String> parts = new ArrayList<>();
        int start = 0;
        int n = input.length();
        while (start < n) {
            int end = Math.min(start + maxLen, n);
            if (end < n) {
                int space = input.lastIndexOf(' ', end);
                if (space > start + maxLen / 2) {
                    end = space;
                }
            }
            parts.add(input.substring(start, end).trim());
            start = end;
            while (start < n && input.charAt(start) == ' ') start++;
        }
        return parts;
    }

    @Override
    public void onDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.onDestroy();
    }

    private final class NazarNativeBridge {

        @JavascriptInterface
        public void speak(final String text, final String langTag) {
            if (text == null || text.trim().isEmpty()) {
                notifyTtsEnded();
                return;
            }
            runOnUiThread(() -> {
                if (tts == null || !ttsReady) {
                    notifyTtsEnded();
                    return;
                }
                Locale target = Locale.forLanguageTag(langTag != null && !langTag.isEmpty() ? langTag : "ru-RU");
                int availability = tts.isLanguageAvailable(target);
                if (availability >= TextToSpeech.LANG_AVAILABLE) {
                    tts.setLanguage(target);
                } else {
                    Locale ru = Locale.forLanguageTag("ru-RU");
                    if (tts.isLanguageAvailable(ru) >= TextToSpeech.LANG_AVAILABLE) {
                        tts.setLanguage(ru);
                    }
                }
                int maxLen = Math.min(3500, Math.max(500, TextToSpeech.getMaxSpeechInputLength() - 200));
                List<String> chunks = chunkText(text.trim(), maxLen);
                for (int i = 0; i < chunks.size(); i++) {
                    int mode = (i == 0) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                    String id = (i == chunks.size() - 1) ? TTS_FINAL_ID : ("nazar-tts-" + i);
                    tts.speak(chunks.get(i), mode, null, id);
                }
            });
        }

        @JavascriptInterface
        public void stopSpeak() {
            runOnUiThread(() -> {
                if (tts != null && ttsReady) {
                    tts.stop();
                }
            });
        }

        @JavascriptInterface
        public void printPage(final String title) {
            runOnUiThread(() -> {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) return;
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) return;
                String jobName = (title != null && !title.trim().isEmpty()) ? title.trim() : "Nazar";
                printManager.print(jobName, webView.createPrintDocumentAdapter(jobName), new PrintAttributes.Builder().build());
            });
        }
    }
}
