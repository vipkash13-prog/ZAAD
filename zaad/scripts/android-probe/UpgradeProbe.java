package org.zaad.upgradeprobe;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

public final class UpgradeProbe extends Instrumentation {
    private String mode;

    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        mode = arguments.getString("mode");
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            Intent intent = new Intent(Intent.ACTION_MAIN);
            intent.setClassName("org.zaad.app", "org.zaad.app.MainActivity");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Activity activity = startActivitySync(intent);
            AtomicReference<WebView> web = new AtomicReference<>();
            runOnMainSync(() -> web.set(findWeb(activity.getWindow().getDecorView())));
            if (web.get() == null) throw new IllegalStateException("WebView missing");
            waitFor(web.get(), "document.querySelectorAll('.tile').length === 14");
            if ("seed".equals(mode)) {
                evaluate(web.get(), "location.hash = '#quran'");
                waitFor(web.get(), "Boolean(document.querySelector('#results article button'))");
                evaluate(web.get(), "document.querySelector('#results article button').click()");
                waitFor(web.get(), "JSON.parse(localStorage.getItem('zaad-saved')).includes('ease')");
                Thread.sleep(8000);
            } else if ("verify".equals(mode)) {
                evaluate(web.get(), "location.hash = '#saved'");
                waitFor(web.get(), "Boolean(document.querySelector('#results article button'))");
                waitFor(web.get(), "JSON.parse(localStorage.getItem('zaad-saved')).includes('ease')");
            } else {
                throw new IllegalArgumentException("Unknown upgrade probe mode");
            }
            result.putString("stream", "\nZAAD_UPGRADE_PROBE_PASS:" + mode + "\n");
            finish(Activity.RESULT_OK, result);
        } catch (Exception error) {
            result.putString("stream", "\nZAAD_UPGRADE_PROBE_FAIL:" + error.getMessage() + "\n");
            finish(Activity.RESULT_CANCELED, result);
        }
    }

    private WebView findWeb(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView found = findWeb(group.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    private String evaluate(WebView web, String expression) throws InterruptedException {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> value = new AtomicReference<>();
        runOnMainSync(() -> web.evaluateJavascript(expression, answer -> {
            value.set(answer);
            done.countDown();
        }));
        if (!done.await(12, TimeUnit.SECONDS)) return null;
        return value.get();
    }

    private void waitFor(WebView web, String condition) throws InterruptedException {
        for (int attempt = 0; attempt < 16; attempt++) {
            if ("true".equals(evaluate(web, condition))) return;
            Thread.sleep(450);
        }
        throw new IllegalStateException("Application state not reached: " + condition);
    }
}
