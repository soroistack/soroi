package dev.soroi.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import java.util.Calendar

object AlarmScheduler {
  const val ACTION_FIRE = "dev.soroi.alarm.FIRE"
  const val EXTRA_ID = "id"
  const val EXTRA_SNOOZE = "snooze"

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

  /** The system drops every alarm on reboot. The clock or time zone can also move. */
  fun rearmAll(context: Context) {
    val now = System.currentTimeMillis()
    AlarmStore.alarms(context).forEach { arm(context, it) }
    AlarmStore.snoozes(context).forEach { (spec, at) ->
      if (at > now) armAt(context, spec.id, at, snooze = true) else AlarmStore.removeSnooze(context, spec.id)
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

  fun nextTrigger(spec: AlarmSpec, from: Long): Long {
    val calendar = Calendar.getInstance().apply {
      timeInMillis = from
      set(Calendar.HOUR_OF_DAY, spec.hour)
      set(Calendar.MINUTE, spec.minute)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
    if (calendar.timeInMillis <= from) calendar.add(Calendar.DAY_OF_YEAR, 1)
    if (spec.days.isEmpty()) return calendar.timeInMillis
    repeat(7) {
      // Calendar counts Sunday as 1. ISO counts Monday as 1 and Sunday as 7.
      val iso = (calendar.get(Calendar.DAY_OF_WEEK) + 5) % 7 + 1
      if (iso in spec.days) return calendar.timeInMillis
      calendar.add(Calendar.DAY_OF_YEAR, 1)
      calendar.set(Calendar.HOUR_OF_DAY, spec.hour)
      calendar.set(Calendar.MINUTE, spec.minute)
    }
    return calendar.timeInMillis
  }

  private fun arm(context: Context, spec: AlarmSpec) {
    armAt(context, spec.id, nextTrigger(spec, System.currentTimeMillis()), snooze = false)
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
