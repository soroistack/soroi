package dev.soroi.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/** Rings one alarm: sound, vibration and a full-screen notification that opens AlarmActivity. */
class AlarmService : Service() {
  companion object {
    private const val ACTION_RING = "dev.soroi.alarm.RING"
    const val ACTION_STOP = "dev.soroi.alarm.STOP"
    const val ACTION_SNOOZE = "dev.soroi.alarm.SNOOZE"
    const val EXTRA_SPEC = "spec"
    const val CHANNEL = "soroi_alarm_ringing"
    private const val LOUD_CHANNEL = "soroi_alarm_without_service"
    private const val NOTIFICATION_ID = 7301
    // Stops ringing after 10 minutes, like the stock clock apps.
    private const val TIMEOUT_MS = 10 * 60_000L

    @Volatile
    var ringing: AlarmSpec? = null
      private set

    fun start(context: Context, spec: AlarmSpec) {
      val intent = Intent(context, AlarmService::class.java)
        .setAction(ACTION_RING)
        .putExtra(EXTRA_SPEC, spec.toJson().toString())
      try {
        if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
      } catch (_: IllegalStateException) {
        // The system refused a background start (no exact alarm permission). The notification rings
        // itself until the person opens it. AlarmActivity then starts the service from the front.
        notifyOnly(context, spec)
      }
    }

    fun command(context: Context, action: String): Intent =
      Intent(context, AlarmService::class.java).setAction(action)

    private fun ensureLoudChannel(context: Context) {
      if (Build.VERSION.SDK_INT < 26) return
      val channel = NotificationChannel(LOUD_CHANNEL, "Alarms without exact timing", NotificationManager.IMPORTANCE_HIGH).apply {
        // By name, not by id: the channel keeps this address, and ids change with app updates.
        setSound(Uri.parse("android.resource://${context.packageName}/raw/soroi_bell"), alarmAudio)
        enableVibration(true)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    fun ensureChannel(context: Context) {
      if (Build.VERSION.SDK_INT < 26) return
      val manager = context.getSystemService(NotificationManager::class.java)
      if (manager.getNotificationChannel(CHANNEL) != null) return
      val channel = NotificationChannel(CHANNEL, "Ringing alarms", NotificationManager.IMPORTANCE_HIGH).apply {
        // The service plays the sound and vibrates itself, on the alarm stream.
        setSound(null, null)
        enableVibration(false)
        setBypassDnd(true)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      manager.createNotificationChannel(channel)
    }

    fun notification(context: Context, spec: AlarmSpec, channel: String = CHANNEL): Notification {
      ensureChannel(context)
      val screen = Intent(context, AlarmActivity::class.java)
        .putExtra(EXTRA_SPEC, spec.toJson().toString())
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
      val screenIntent = PendingIntent.getActivity(
        context, 0, screen, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, channel)
      else @Suppress("DEPRECATION") Notification.Builder(context).setPriority(Notification.PRIORITY_MAX)
      builder
        .setSmallIcon(R.drawable.soroi_alarm_small)
        .setContentTitle(spec.label.ifBlank { "Alarm" })
        .setContentText(String.format("%02d:%02d", spec.hour, spec.minute))
        .setCategory(Notification.CATEGORY_ALARM)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setShowWhen(false)
        .setContentIntent(screenIntent)
        .setFullScreenIntent(screenIntent, true)
      if (spec.snoozeMinutes > 0) {
        builder.addAction(
          Notification.Action.Builder(null, "Snooze", serviceIntent(context, ACTION_SNOOZE, spec)).build(),
        )
      }
      builder.addAction(Notification.Action.Builder(null, "Stop", serviceIntent(context, ACTION_STOP, spec)).build())
      return builder.build()
    }

    // Carries the alarm, because the service may not run yet when only the notification rang.
    private fun serviceIntent(context: Context, action: String, spec: AlarmSpec): PendingIntent =
      PendingIntent.getService(
        context, action.hashCode(), command(context, action).putExtra(EXTRA_SPEC, spec.toJson().toString()),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

    private fun notifyOnly(context: Context, spec: AlarmSpec) {
      ensureLoudChannel(context)
      val loud = notification(context, spec, LOUD_CHANNEL)
      loud.flags = loud.flags or Notification.FLAG_INSISTENT
      context.getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, loud)
    }

    fun soundUri(context: Context, sound: String): Uri? =
      if (sound == "default") {
        RingtoneManager.getActualDefaultRingtoneUri(context, RingtoneManager.TYPE_ALARM)
          ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
      } else {
        rawUri(context, "soroi_$sound")
      }

    fun rawUri(context: Context, name: String): Uri? {
      val id = context.resources.getIdentifier(name, "raw", context.packageName)
      return if (id == 0) null else Uri.parse("android.resource://${context.packageName}/$id")
    }

    val alarmAudio: AudioAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
  }

  private val handler = Handler(Looper.getMainLooper())
  private val timeout = Runnable { finish() }
  private var player: MediaPlayer? = null
  private var vibrator: Vibrator? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var focus: AudioFocusRequest? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_RING -> {
        val spec = AlarmSpec.fromString(intent.getStringExtra(EXTRA_SPEC))
        if (spec == null) {
          finish()
        } else if (ringing?.id != spec.id) {
          ring(spec)
        }
      }
      ACTION_SNOOZE -> {
        val spec = ringing ?: AlarmSpec.fromString(intent.getStringExtra(EXTRA_SPEC))
        spec?.let { AlarmScheduler.snooze(this, it) }
        finish()
      }
      else -> finish()
    }
    return START_NOT_STICKY
  }

  private fun ring(spec: AlarmSpec) {
    // A second alarm at the same time replaces the first one.
    silence()
    ringing = spec
    val notification = notification(this, spec)
    if (Build.VERSION.SDK_INT >= 29) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    wakeLock = getSystemService(PowerManager::class.java)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "soroi:alarm")
      .apply { acquire(TIMEOUT_MS + 60_000L) }
    requestFocus()
    play(spec)
    vibrate()
    handler.postDelayed(timeout, TIMEOUT_MS)
    AlarmActivity.refresh()
  }

  // Tries the picked sound, then the bundled bell, so a missing system ringtone never leaves it silent.
  private fun play(spec: AlarmSpec) {
    val picked = runCatching { soundUri(this, spec.sound) }.getOrNull()
    val candidates = listOfNotNull(picked, rawUri(this, "soroi_bell"))
    for (uri in candidates) {
      val next = MediaPlayer()
      try {
        next.setAudioAttributes(alarmAudio)
        next.setDataSource(this, uri)
        next.isLooping = true
        next.prepare()
        next.start()
        player = next
        return
      } catch (_: Exception) {
        next.release()
      }
    }
  }

  private fun vibrate() {
    val target = if (Build.VERSION.SDK_INT >= 31) {
      getSystemService(VibratorManager::class.java).defaultVibrator
    } else {
      @Suppress("DEPRECATION") getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    }
    vibrator = target
    val pattern = longArrayOf(0, 600, 600)
    if (Build.VERSION.SDK_INT >= 26) {
      @Suppress("DEPRECATION") target.vibrate(VibrationEffect.createWaveform(pattern, 0), alarmAudio)
    } else {
      @Suppress("DEPRECATION") target.vibrate(pattern, 0)
    }
  }

  private fun requestFocus() {
    if (Build.VERSION.SDK_INT < 26) return
    val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      .setAudioAttributes(alarmAudio)
      .build()
    getSystemService(AudioManager::class.java).requestAudioFocus(request)
    focus = request
  }

  private fun silence() {
    handler.removeCallbacks(timeout)
    player?.runCatching { stop(); release() }
    player = null
    vibrator?.cancel()
    vibrator = null
    focus?.let { if (Build.VERSION.SDK_INT >= 26) getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) }
    focus = null
    wakeLock?.runCatching { if (isHeld) release() }
    wakeLock = null
  }

  private fun finish() {
    silence()
    ringing = null
    if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
    getSystemService(NotificationManager::class.java).cancel(NOTIFICATION_ID)
    AlarmActivity.close()
    stopSelf()
  }

  override fun onDestroy() {
    silence()
    ringing = null
    super.onDestroy()
  }
}
