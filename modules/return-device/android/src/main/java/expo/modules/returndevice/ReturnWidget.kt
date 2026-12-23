package expo.modules.returndevice

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/**
 * A small home-screen widget: one line and one tap. The line comes from the app and never
 * contains anything the person wrote, because anyone can see a home screen.
 */
class ReturnWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    draw(context, manager, ids)
  }

  companion object {
    private const val PREFS = "return_widget"
    private const val LINK = "return://moment"

    fun save(context: Context, line: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("line", line).apply()
      val manager = AppWidgetManager.getInstance(context)
      draw(context, manager, manager.getAppWidgetIds(ComponentName(context, ReturnWidget::class.java)))
    }

    private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
      if (ids.isEmpty()) return
      val line = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("line", null)
        ?: context.getString(R.string.return_widget_default)
      val open = Intent(Intent.ACTION_VIEW, Uri.parse(LINK))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      val views = RemoteViews(context.packageName, R.layout.return_widget)
      views.setTextViewText(R.id.return_widget_text, line)
      views.setOnClickPendingIntent(R.id.return_widget_root, tap)
      manager.updateAppWidget(ids, views)
    }
  }
}
