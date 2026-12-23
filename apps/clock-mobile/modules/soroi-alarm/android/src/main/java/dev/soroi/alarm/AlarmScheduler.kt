package dev.soroi.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import java.util.TimeZone

object AlarmScheduler {
  const val ACTION_FIRE = "dev.soroi.alarm.FIRE"
  const val EXTRA_ID = "id"
  const val EXTRA_SNOOZE = "snooze"
  // A missed alarm goes through AlarmManager too: Android 15 lets no media service start from a boot broadcast.
  private const val SOON_MS = 1000L

  fun schedule(context: Context, spec: AlarmSpec) {
    cancel(context, spec.id)
    AlarmStore.putAlarm(context, spec)
    arm(context, spec)
  }

  fun cancel(context: Context, id: String) {
    AlarmStore.removeAlarm(context, id)
    AlarmStore.removeSnooze(context, id)
    val manager = context.getSystemService(AlarmManager::class.java)
    for (snooze in listOf(false, true)) {
      val pending = fireIntent(context, id, snooze)
      manager.cancel(pending)
      pending.cancel()
    }
  }

  /** Alarms that will still ring: set ones and snoozed ones. A one-time alarm leaves the list after it rang. */
  fun scheduledIds(context: Context): List<String> =
    (AlarmStore.alarms(context).map { it.id } + AlarmStore.snoozes(context).map { it.first.id }).distinct()

  /**
   * The system drops every alarm on reboot and on "Force stop". The clock or time zone can also move.
   * An alarm or snooze that was just missed rings now.
   */
  fun rearmAll(context: Context) {
    val now = System.currentTimeMillis()
    val zone = TimeZone.getDefault()
    AlarmStore.alarms(context).forEach { spec ->
      val planned = AlarmStore.plannedDay(context, spec.id)
      val at = AlarmTimes.again(spec.hour, spec.minute, spec.days, planned, now, zone)
      if (at > now) arm(context, spec, at) else armAt(context, spec.id, now + SOON_MS, snooze = false)
    }
    AlarmStore.snoozes(context).forEach { (spec, at) ->
      when {
        // The clock can move back. A snooze never waits longer than its own minutes.
        at > now -> armAt(context, spec.id, minOf(at, now + spec.snoozeMinutes * 60_000L), snooze = true)
        now - at <= AlarmTimes.LATE_MS -> armAt(context, spec.id, now + SOON_MS, snooze = true)
        else -> AlarmStore.removeSnooze(context, spec.id)
      }
    }
  }

  fun snooze(context: Context, spec: AlarmSpec) {
    val at = System.currentTimeMillis() + spec.snoozeMinutes * 60_000L
    AlarmStore.putSnooze(context, spec, at)
    armAt(context, spec.id, at, snooze = true)
  }

  /** Called when an alarm goes off. Arms the next ring of a repeating alarm and returns what to ring. */
  fun fired(context: Context, id: String, snooze: Boolean): AlarmSpec? {
    if (snooze) {
      val spec = AlarmStore.snooze(context, id)
      AlarmStore.removeSnooze(context, id)
      return spec
    }
    val spec = AlarmStore.alarm(context, id) ?: return null
    if (spec.days.isEmpty()) AlarmStore.removeAlarm(context, id) else arm(context, spec)
    return spec
  }

  private fun arm(context: Context, spec: AlarmSpec) {
    val now = System.currentTimeMillis()
    arm(context, spec, AlarmTimes.next(spec.hour, spec.minute, spec.days, now, TimeZone.getDefault()))
  }

  private fun arm(context: Context, spec: AlarmSpec, at: Long) {
    AlarmStore.putPlannedDay(context, spec.id, AlarmTimes.day(at, TimeZone.getDefault()))
    armAt(context, spec.id, at, snooze = false)
  }

  // setAlarmClock wakes the phone from Doze, shows the alarm icon and the next alarm on the lock screen.
  // Without the exact alarm permission it falls back to a while-idle alarm, which can ring some minutes late.
  private fun armAt(context: Context, id: String, at: Long, snooze: Boolean) {
    val manager = context.getSystemService(AlarmManager::class.java)
    val fire = fireIntent(context, id, snooze)
    try {
      manager.setAlarmClock(AlarmManager.AlarmClockInfo(at, openAppIntent(context)), fire)
    } catch (_: SecurityException) {
      manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire)
    }
  }

  // The data URI makes the alarm and its snooze two separate pending intents.
  private fun fireIntent(context: Context, id: String, snooze: Boolean): PendingIntent {
    val intent = Intent(context, AlarmReceiver::class.java)
      .setAction(ACTION_FIRE)
      .setData(Uri.parse("soroi-alarm://${if (snooze) "snooze" else "alarm"}/$id"))
      .putExtra(EXTRA_ID, id)
      .putExtra(EXTRA_SNOOZE, snooze)
    return PendingIntent.getBroadcast(
      context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun openAppIntent(context: Context): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    return PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_IMMUTABLE)
  }
}
