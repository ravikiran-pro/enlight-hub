package expo.modules.returndevice

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class Shortcut : Record {
  @Field val id: String = ""
  @Field val label: String = ""
  @Field val link: String = ""
}

/**
 * Things only the phone itself can do, all optional: reading how long apps were open (after
 * the person allows it in system settings), the home-screen widget, and long-press shortcuts.
 * Nothing here runs in the background and nothing leaves the phone.
 */
class ReturnDeviceModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ReturnDevice")

    Function("usageAllowed") {
      usageAllowed()
    }

    // The list of apps with this access. The person decides there, not in a pop-up.
    Function("openUsageSettings") {
      context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    // Each time an app came to the front and left again, between two moments in milliseconds.
    AsyncFunction("usageBetween") { from: Double, to: Double ->
      if (usageAllowed()) sessions(from.toLong(), to.toLong()) else emptyList()
    }

    Function("setWidgetLine") { line: String ->
      ReturnWidget.save(context, line)
    }

    Function("setShortcuts") { items: List<Shortcut> ->
      setShortcuts(items)
    }
  }

  private fun usageAllowed(): Boolean {
    val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    @Suppress("DEPRECATION")
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  private fun sessions(from: Long, to: Long): List<Map<String, Any>> {
    val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val events = manager.queryEvents(from, to) ?: return emptyList()
    val packages = context.packageManager
    val home = packages.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
    val hidden = setOf(home, context.packageName, "com.android.systemui")
    val names = HashMap<String, String>()
    val out = ArrayList<Map<String, Any>>()
    val event = UsageEvents.Event()
    var current: String? = null
    var since = 0L

    fun close(at: Long) {
      val name = current
      if (name != null && name !in hidden && at > since) {
        val label = names.getOrPut(name) {
          try {
            packages.getApplicationLabel(packages.getApplicationInfo(name, 0)).toString()
          } catch (e: PackageManager.NameNotFoundException) {
            name
          }
        }
        out.add(mapOf("app" to name, "label" to label, "start" to since.toDouble(), "end" to at.toDouble()))
      }
      current = null
    }

    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      when (event.eventType) {
        // 1 is ACTIVITY_RESUMED, 2 is ACTIVITY_PAUSED. The older names have the same values.
        1 -> if (event.packageName != current) {
          close(event.timeStamp)
          current = event.packageName
          since = event.timeStamp
        }
        // 16 is SCREEN_NON_INTERACTIVE, 26 is DEVICE_SHUTDOWN.
        16, 26 -> close(event.timeStamp)
      }
    }
    close(minOf(to, System.currentTimeMillis()))
    return out
  }

  private fun setShortcuts(items: List<Shortcut>) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return
    val manager = context.getSystemService(ShortcutManager::class.java) ?: return
    manager.dynamicShortcuts = items.take(manager.maxShortcutCountPerActivity).mapIndexed { i, s ->
      ShortcutInfo.Builder(context, s.id)
        .setShortLabel(s.label)
        .setRank(i)
        .setIntent(Intent(Intent.ACTION_VIEW, Uri.parse(s.link)).setPackage(context.packageName))
        .build()
    }
  }
}
