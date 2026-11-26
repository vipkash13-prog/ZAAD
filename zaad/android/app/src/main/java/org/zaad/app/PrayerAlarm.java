package org.zaad.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class PrayerAlarm extends BroadcastReceiver {
    private static final String CHANNEL = "zaad_prayer_adhan";
    private static final int MAX_ALARMS = 35;

    private static PendingIntent alarm(Context context, int id, String label, int flags) {
        Intent intent = new Intent(context, PrayerAlarm.class).putExtra("prayer", label).putExtra("id", id);
        return PendingIntent.getBroadcast(context, id, intent, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    static void replaceSchedule(Context context, String schedule) {
        if (schedule.length() > 10000) return;
        try {
            JSONArray events = new JSONArray(schedule);
            if (events.length() > MAX_ALARMS) return;
            AlarmManager alarms = context.getSystemService(AlarmManager.class);
            long now = System.currentTimeMillis();
            for (int id = 0; id < MAX_ALARMS; id++) {
                PendingIntent existing = alarm(context, id, "", PendingIntent.FLAG_NO_CREATE);
                if (existing != null) {
                    alarms.cancel(existing);
                    existing.cancel();
                }
                if (id >= events.length()) continue;
                JSONObject event = events.getJSONObject(id);
                long at = event.optLong("at");
                String label = event.optString("label");
                if (at <= now || at - now > 8L * 24 * 60 * 60 * 1000 || label.isEmpty() || label.length() > 32) continue;
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at,
                    alarm(context, id, label, PendingIntent.FLAG_UPDATE_CURRENT));
            }
        } catch (JSONException ignored) {
            // The local web app supplies a finite list of prayer times.
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        Uri sound = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.adhan);
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "الأذان ومواقيت الصلاة", NotificationManager.IMPORTANCE_HIGH);
            channel.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build());
            manager.createNotificationChannel(channel);
            builder = new Notification.Builder(context, CHANNEL);
        } else {
            builder = new Notification.Builder(context).setSound(sound);
        }
        Intent open = new Intent(context, MainActivity.class);
        PendingIntent action = PendingIntent.getActivity(context, 0, open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        manager.notify(100 + intent.getIntExtra("id", 0), builder
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("حان وقت الصلاة · زاد")
            .setContentText(intent.getStringExtra("prayer"))
            .setContentIntent(action)
            .setAutoCancel(true)
            .build());
    }
}
