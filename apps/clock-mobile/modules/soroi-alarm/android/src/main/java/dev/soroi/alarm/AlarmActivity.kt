package dev.soroi.alarm

import android.app.Activity
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextClock
import android.widget.TextView
import java.lang.ref.WeakReference

/** The screen that shows over the lock screen while an alarm rings. Native, so it opens without React. */
class AlarmActivity : Activity() {
  companion object {
    private var shown: WeakReference<AlarmActivity>? = null

    fun close() {
      shown?.get()?.runOnUiThread { shown?.get()?.finish() }
    }

    fun refresh() {
      shown?.get()?.let { activity -> activity.runOnUiThread { activity.render() } }
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= 27) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    shown = WeakReference(this)
    // Opened by the fallback notification: the service did not start in the background, so start it now.
    val spec = AlarmSpec.fromString(intent.getStringExtra(AlarmService.EXTRA_SPEC))
    if (AlarmService.ringing == null && spec != null) AlarmService.start(this, spec)
    render(spec)
  }

  override fun onDestroy() {
    if (shown?.get() === this) shown = null
    super.onDestroy()
  }

  private fun dp(value: Int): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

  fun render(fallback: AlarmSpec? = null) {
    val spec = AlarmService.ringing ?: fallback
    if (spec == null) {
      finish()
      return
    }
    val theme = AlarmStore.theme(this)
    window.statusBarColor = theme.canvas
    window.navigationBarColor = theme.canvas

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setBackgroundColor(theme.canvas)
      setPadding(dp(24), dp(96), dp(24), dp(56))
    }
    root.addView(TextClock(this).apply {
      setTextColor(theme.fg)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 80f)
      typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
      gravity = Gravity.CENTER
    })
    root.addView(TextView(this).apply {
      text = spec.label.ifBlank { "Alarm" }
      setTextColor(theme.fgMuted)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
      gravity = Gravity.CENTER
      setPadding(0, dp(8), 0, 0)
    })
    root.addView(View(this), LinearLayout.LayoutParams(0, 0, 1f))
    if (spec.snoozeMinutes > 0) {
      root.addView(
        button("Snooze ${spec.snoozeMinutes} min", theme.raised, theme.fg) {
          startService(AlarmService.command(this, AlarmService.ACTION_SNOOZE))
        },
      )
      root.addView(View(this), LinearLayout.LayoutParams(0, dp(12)))
    }
    root.addView(
      button("Stop", theme.accent, theme.accentInk) {
        startService(AlarmService.command(this, AlarmService.ACTION_STOP))
      },
    )
    setContentView(root)
  }

  private fun button(label: String, fill: Int, ink: Int, onClick: () -> Unit): TextView =
    TextView(this).apply {
      text = label
      setTextColor(ink)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
      typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
      gravity = Gravity.CENTER
      background = GradientDrawable().apply {
        setColor(fill)
        cornerRadius = dp(16).toFloat()
      }
      layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(64))
      setOnClickListener {
        onClick()
        finish()
      }
    }
}
