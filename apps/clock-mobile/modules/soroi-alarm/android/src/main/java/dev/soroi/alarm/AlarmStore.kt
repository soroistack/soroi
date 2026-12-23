package dev.soroi.alarm

import android.content.Context
import android.content.SharedPreferences
import android.graphics.Color
import org.json.JSONObject

/**
 * The alarms the phone must ring, kept natively so they ring and re-arm without the JS app.
 * The app keeps its own list; it sends every change here. Device-protected storage opens before the
 * first unlock, so alarms also ring after a restart in the night.
 */
object AlarmStore {
  private const val ALARMS = "alarms"
  private const val SNOOZES = "snoozes"
  private const val PLANNED = "planned"
  private const val THEME = "theme"

  private fun prefs(context: Context): SharedPreferences =
    context.createDeviceProtectedStorageContext().getSharedPreferences("soroi_alarm", Context.MODE_PRIVATE)

  private fun read(context: Context, key: String): JSONObject =
    runCatching { JSONObject(prefs(context).getString(key, "{}") ?: "{}") }.getOrDefault(JSONObject())

  private fun write(context: Context, key: String, value: JSONObject) {
    prefs(context).edit().putString(key, value.toString()).commit()
  }

  @Synchronized
  fun alarms(context: Context): List<AlarmSpec> {
    val all = read(context, ALARMS)
    return all.keys().asSequence().mapNotNull { AlarmSpec.fromString(all.optString(it)) }.toList()
  }

  @Synchronized
  fun alarm(context: Context, id: String): AlarmSpec? =
    AlarmSpec.fromString(read(context, ALARMS).optString(id, null))

  @Synchronized
  fun putAlarm(context: Context, spec: AlarmSpec) {
    write(context, ALARMS, read(context, ALARMS).put(spec.id, spec.toJson().toString()))
  }

  @Synchronized
  fun removeAlarm(context: Context, id: String) {
    val all = read(context, ALARMS)
    all.remove(id)
    write(context, ALARMS, all)
    val planned = read(context, PLANNED)
    planned.remove(id)
    write(context, PLANNED, planned)
  }

  /** The day of the next ring as yyyymmdd, or 0. It tells after a restart if the alarm was missed. */
  @Synchronized
  fun plannedDay(context: Context, id: String): Int = read(context, PLANNED).optInt(id, 0)

  @Synchronized
  fun putPlannedDay(context: Context, id: String, day: Int) {
    write(context, PLANNED, read(context, PLANNED).put(id, day))
  }

  /** A snoozed alarm keeps its own copy of the alarm, as a one-time alarm is gone after it rang. */
  @Synchronized
  fun snoozes(context: Context): List<Pair<AlarmSpec, Long>> {
    val all = read(context, SNOOZES)
    return all.keys().asSequence().mapNotNull { key ->
      val entry = all.optJSONObject(key) ?: return@mapNotNull null
      val spec = AlarmSpec.fromString(entry.optString("spec")) ?: return@mapNotNull null
      spec to entry.optLong("at")
    }.toList()
  }

  @Synchronized
  fun snooze(context: Context, id: String): AlarmSpec? =
    AlarmSpec.fromString(read(context, SNOOZES).optJSONObject(id)?.optString("spec"))

  @Synchronized
  fun putSnooze(context: Context, spec: AlarmSpec, at: Long) {
    val entry = JSONObject().put("spec", spec.toJson().toString()).put("at", at)
    write(context, SNOOZES, read(context, SNOOZES).put(spec.id, entry))
  }

  @Synchronized
  fun removeSnooze(context: Context, id: String) {
    val all = read(context, SNOOZES)
    all.remove(id)
    write(context, SNOOZES, all)
  }

  fun saveTheme(context: Context, theme: Map<String, String>) {
    prefs(context).edit().putString(THEME, JSONObject(theme).toString()).apply()
  }

  fun theme(context: Context): RingTheme {
    val saved = runCatching { JSONObject(prefs(context).getString(THEME, "{}") ?: "{}") }
      .getOrDefault(JSONObject())
    fun color(key: String, fallback: String): Int =
      runCatching { Color.parseColor(saved.optString(key, fallback)) }.getOrDefault(Color.parseColor(fallback))
    // Rosé Pine, the dark Soroi palette, until the app sends the picked theme.
    return RingTheme(
      canvas = color("canvas", "#191724"),
      fg = color("fg", "#e0def4"),
      fgMuted = color("fgMuted", "#908caa"),
      raised = color("raised", "#26233a"),
      accent = color("accent", "#c4a7e7"),
      accentInk = color("accentInk", "#191724"),
    )
  }
}
