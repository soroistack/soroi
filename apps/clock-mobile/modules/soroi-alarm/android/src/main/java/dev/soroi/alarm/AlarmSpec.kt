package dev.soroi.alarm

import org.json.JSONArray
import org.json.JSONObject

/** One alarm as the app sets it. days holds ISO weekdays (1 = Monday). No days means it rings once. */
data class AlarmSpec(
  val id: String,
  val hour: Int,
  val minute: Int,
  val days: List<Int>,
  val label: String,
  val sound: String,
  val snoozeMinutes: Int,
) {
  fun toJson(): JSONObject = JSONObject()
    .put("id", id)
    .put("hour", hour)
    .put("minute", minute)
    .put("days", JSONArray(days))
    .put("label", label)
    .put("sound", sound)
    .put("snoozeMinutes", snoozeMinutes)

  companion object {
    fun fromJson(json: JSONObject): AlarmSpec {
      val days = json.optJSONArray("days") ?: JSONArray()
      return AlarmSpec(
        id = json.getString("id"),
        hour = json.getInt("hour"),
        minute = json.getInt("minute"),
        days = (0 until days.length()).map { days.getInt(it) },
        label = json.optString("label", ""),
        sound = json.optString("sound", "default"),
        snoozeMinutes = json.optInt("snoozeMinutes", 0),
      )
    }

    fun fromString(value: String?): AlarmSpec? =
      value?.let { runCatching { fromJson(JSONObject(it)) }.getOrNull() }
  }
}

/** The colours of the ringing screen. The app sends them when the person picks a theme. */
data class RingTheme(
  val canvas: Int,
  val fg: Int,
  val fgMuted: Int,
  val raised: Int,
  val accent: Int,
  val accentInk: Int,
)
