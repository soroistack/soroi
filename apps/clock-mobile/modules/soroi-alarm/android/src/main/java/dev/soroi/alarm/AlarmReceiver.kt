package dev.soroi.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != AlarmScheduler.ACTION_FIRE) return
    val id = intent.getStringExtra(AlarmScheduler.EXTRA_ID) ?: return
    val snooze = intent.getBooleanExtra(AlarmScheduler.EXTRA_SNOOZE, false)
    val spec = AlarmScheduler.fired(context, id, snooze) ?: return
    AlarmService.start(context, spec)
  }
}

class RearmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    AlarmScheduler.rearmAll(context)
  }
}
