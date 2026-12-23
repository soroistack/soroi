package dev.soroi.alarm

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class AlarmRecord : Record {
  @Field val id: String = ""
  @Field val hour: Int = 7
  @Field val minute: Int = 0
  @Field val days: List<Int> = emptyList()
  @Field val label: String = ""
  @Field val sound: String = "default"
  @Field val snoozeMinutes: Int = 0

  fun toSpec() = AlarmSpec(id, hour, minute, days, label, sound, snoozeMinutes)
}

class SoroiAlarmModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  private var preview: MediaPlayer? = null

  override fun definition() = ModuleDefinition {
    Name("SoroiAlarm")

    AsyncFunction("schedule") { alarm: AlarmRecord ->
      AlarmScheduler.schedule(context, alarm.toSpec())
    }

    AsyncFunction("cancel") { id: String ->
      AlarmScheduler.cancel(context, id)
    }

    // Arms them again first. "Force stop" takes the alarms out of the system but not out of our store.
    AsyncFunction("scheduledIds") {
      AlarmScheduler.rearmAll(context)
      AlarmScheduler.scheduledIds(context)
    }

    // With notifications off nothing else shows Stop and Snooze, so opening the app does.
    // No spec in the intent: an alarm that stops just now must not start again.
    OnActivityEntersForeground {
      if (AlarmService.ringing != null) {
        context.startActivity(Intent(context, AlarmActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    // Notifications are asked for in JS with PermissionsAndroid. The other two are settings screens.
    AsyncFunction("permissions") {
      permissions()
    }

    AsyncFunction("requestPermissions") {
      permissions()
    }

    Function("openSettings") { kind: String ->
      openSettings(kind)
    }

    Function("setTheme") { theme: Map<String, String> ->
      AlarmStore.saveTheme(context, theme)
    }

    Function("previewSound") { sound: String ->
      stopPreview()
      val uri = AlarmService.soundUri(context, sound) ?: return@Function
      preview = runCatching {
        MediaPlayer().apply {
          setAudioAttributes(AlarmService.alarmAudio)
          setDataSource(context, uri)
          prepare()
          start()
        }
      }.getOrNull()
    }

    Function("stopPreview") {
      stopPreview()
    }

    OnDestroy {
      stopPreview()
    }
  }

  private fun stopPreview() {
    preview?.runCatching { stop(); release() }
    preview = null
  }

  private fun permissions(): Map<String, Any> {
    val notifications = context.getSystemService(NotificationManager::class.java)
    val alarms = context.getSystemService(AlarmManager::class.java)
    // The person can also turn off or quieten only the "Ringing alarms" category.
    AlarmService.ensureChannel(context)
    val shows = Build.VERSION.SDK_INT < 26 ||
      notifications.getNotificationChannel(AlarmService.CHANNEL).importance >= NotificationManager.IMPORTANCE_HIGH
    return mapOf(
      "alarms" to "granted",
      "notifications" to (notifications.areNotificationsEnabled() && shows),
      "fullScreen" to (Build.VERSION.SDK_INT < 34 || notifications.canUseFullScreenIntent()),
      "exactAlarms" to (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()),
    )
  }

  private fun openSettings(kind: String) {
    val pkg = Uri.parse("package:${context.packageName}")
    val intent = when {
      kind == "fullScreen" && Build.VERSION.SDK_INT >= 34 ->
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg)
      kind == "exactAlarms" && Build.VERSION.SDK_INT >= 31 ->
        Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg)
      kind == "notifications" && Build.VERSION.SDK_INT >= 26 ->
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
      else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
    }
    context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
}
