package com.wallora.app
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

class SolanaCalendarWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { id -> showState(context, manager, id, "Refreshing Solana events…", "Official calendar") }
        val pending = goAsync()
        Thread {
            try {
                val endpoint = BuildConfig.WALLORA_URL.trimEnd('/') + "/api/solana-events"
                val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"; connectTimeout = 8000; readTimeout = 10000
                    setRequestProperty("Accept", "application/json")
                }
                val payload = try {
                    if (connection.responseCode !in 200..299) throw IllegalStateException("Calendar unavailable")
                    connection.inputStream.bufferedReader().use { it.readText() }
                } finally { connection.disconnect() }
                val events = JSONObject(payload).optJSONArray("events")
                val upcoming = (0 until (events?.length() ?: 0)).mapNotNull { i ->
                    events?.optJSONObject(i)?.let { event ->
                        val start = event.optString("startAt")
                        if (start.isBlank()) null else Triple(start, event.optString("title", "Solana event"), event.optString("place"))
                    }
                }.sortedBy { it.first }.firstOrNull()
                val title = upcoming?.second ?: "No dated events listed"
                val subtitle = upcoming?.let {
                    val date = DateTimeFormatter.ofPattern("EEE, d MMM · h:mm a")
                        .withZone(ZoneId.systemDefault()).format(Instant.parse(it.first))
                    if (it.third.isBlank()) date else "$date · ${it.third}"
                } ?: "Open WALLORA for the latest calendar"
                ids.forEach { id -> showState(context, manager, id, title, subtitle) }
            } catch (_: Exception) {
                ids.forEach { id -> showState(context, manager, id, "Events unavailable", "Tap to open WALLORA and retry") }
            } finally { pending.finish() }
        }.start()
    }
    private fun showState(context: Context, manager: AppWidgetManager, id: Int, title: String, subtitle: String) {
        val views = RemoteViews(context.packageName, R.layout.widget_solana_calendar)
        views.setTextViewText(R.id.widget_event_title, title)
        views.setTextViewText(R.id.widget_event_subtitle, subtitle)
        val pending = PendingIntent.getActivity(context, id, Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        views.setOnClickPendingIntent(R.id.widget_solana_root, pending)
        manager.updateAppWidget(id, views)
    }
}