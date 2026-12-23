import ActivityKit
import AlarmKit
import AVFoundation
import ExpoModulesCore
import SwiftUI
import UIKit

// The widget target declares the same empty type. Live Activities match the attributes by type name.
struct SoroiAlarmMetadata: AlarmMetadata {}

struct AlarmRecord: Record {
  @Field var id: String = ""
  @Field var hour: Int = 7
  @Field var minute: Int = 0
  @Field var days: [Int] = []
  @Field var label: String = ""
  @Field var sound: String = "default"
  @Field var snoozeMinutes: Int = 0
}

private let weekdays: [Int: Locale.Weekday] = [
  1: .monday, 2: .tuesday, 3: .wednesday, 4: .thursday, 5: .friday, 6: .saturday, 7: .sunday,
]

private let tintKey = "soroiAlarmTint"

public class SoroiAlarmModule: Module {
  private var preview: AVAudioPlayer?

  public func definition() -> ModuleDefinition {
    Name("SoroiAlarm")

    AsyncFunction("schedule") { (alarm: AlarmRecord, promise: Promise) in
      Task {
        do {
          try await Self.schedule(alarm)
          promise.resolve(nil)
        } catch {
          promise.reject("ERR_ALARM_SCHEDULE", error.localizedDescription)
        }
      }
    }

    AsyncFunction("cancel") { (id: String) in
      guard let uuid = UUID(uuidString: id) else { return }
      try? AlarmManager.shared.cancel(id: uuid)
    }

    // AlarmKit drops a one-time alarm after it rang, and keeps a snoozed one until it is stopped.
    // An error must reach the app: an empty list would mean that every one-time alarm rang.
    AsyncFunction("scheduledIds") { () throws -> [String] in
      let alarms = try AlarmManager.shared.alarms
      return alarms.map { $0.id.uuidString.lowercased() }
    }

    AsyncFunction("permissions") { () -> [String: Any] in
      Self.permissions(AlarmManager.shared.authorizationState)
    }

    AsyncFunction("requestPermissions") { (promise: Promise) in
      Task {
        let state = (try? await AlarmManager.shared.requestAuthorization()) ?? AlarmManager.shared.authorizationState
        promise.resolve(Self.permissions(state))
      }
    }

    Function("openSettings") { (_: String) in
      DispatchQueue.main.async {
        if let url = URL(string: UIApplication.openSettingsURLString) {
          UIApplication.shared.open(url)
        }
      }
    }

    Function("setTheme") { (theme: [String: String]) in
      if let accent = theme["accent"] {
        UserDefaults.standard.set(accent, forKey: tintKey)
      }
    }

    Function("previewSound") { (sound: String) in
      self.preview?.stop()
      self.preview = nil
      guard let url = Bundle.main.url(forResource: "soroi_\(sound)", withExtension: "wav") else { return }
      try? AVAudioSession.sharedInstance().setCategory(.playback)
      self.preview = try? AVAudioPlayer(contentsOf: url)
      self.preview?.play()
    }

    Function("stopPreview") {
      self.preview?.stop()
      self.preview = nil
    }
  }

  private static func permissions(_ state: AlarmManager.AuthorizationState) -> [String: Any] {
    let alarms: String
    switch state {
    case .authorized: alarms = "granted"
    case .denied: alarms = "denied"
    default: alarms = "undetermined"
    }
    return ["alarms": alarms, "notifications": true, "fullScreen": true, "exactAlarms": true]
  }

  private static func schedule(_ alarm: AlarmRecord) async throws {
    guard let id = UUID(uuidString: alarm.id) else {
      throw NSError(domain: "SoroiAlarm", code: 1, userInfo: [NSLocalizedDescriptionKey: "Bad alarm id"])
    }
    var state = AlarmManager.shared.authorizationState
    if state == .notDetermined {
      state = try await AlarmManager.shared.requestAuthorization()
    }
    guard state == .authorized else {
      throw NSError(domain: "SoroiAlarm", code: 2, userInfo: [NSLocalizedDescriptionKey: "Alarms are off. Allow them for Clock in Settings."])
    }
    try? AlarmManager.shared.cancel(id: id)

    let tint = Color(hex: UserDefaults.standard.string(forKey: tintKey) ?? "#c4a7e7")
    let title = LocalizedStringResource(stringLiteral: alarm.label.isEmpty ? "Alarm" : alarm.label)
    let snooze = alarm.snoozeMinutes > 0
    let snoozeButton = AlarmButton(text: "Snooze", textColor: tint, systemImageName: "zzz")

    let alert: AlarmPresentation.Alert
    if #available(iOS 26.1, *) {
      alert = AlarmPresentation.Alert(
        title: title,
        secondaryButton: snooze ? snoozeButton : nil,
        secondaryButtonBehavior: snooze ? .countdown : nil
      )
    } else {
      alert = AlarmPresentation.Alert(
        title: title,
        stopButton: AlarmButton(text: "Stop", textColor: tint, systemImageName: "stop.circle"),
        secondaryButton: snooze ? snoozeButton : nil,
        secondaryButtonBehavior: snooze ? .countdown : nil
      )
    }
    // Snooze is a post-alert countdown. The widget target shows it as a Live Activity.
    let presentation = snooze
      ? AlarmPresentation(
        alert: alert,
        countdown: AlarmPresentation.Countdown(
          title: title,
          pauseButton: AlarmButton(text: "Pause", textColor: tint, systemImageName: "pause.fill")
        ),
        paused: AlarmPresentation.Paused(
          title: "Paused",
          resumeButton: AlarmButton(text: "Resume", textColor: tint, systemImageName: "play.fill")
        )
      )
      : AlarmPresentation(alert: alert)

    let attributes = AlarmAttributes<SoroiAlarmMetadata>(
      presentation: presentation,
      metadata: SoroiAlarmMetadata(),
      tintColor: tint
    )
    let days = alarm.days.compactMap { weekdays[$0] }
    let schedule = Alarm.Schedule.relative(.init(
      time: .init(hour: alarm.hour, minute: alarm.minute),
      repeats: days.isEmpty ? .never : .weekly(days)
    ))
    let sound: AlertConfiguration.AlertSound = alarm.sound == "default"
      ? .default
      : .named("soroi_\(alarm.sound).wav")
    let configuration = AlarmManager.AlarmConfiguration(
      countdownDuration: snooze
        ? Alarm.CountdownDuration(preAlert: nil, postAlert: TimeInterval(alarm.snoozeMinutes * 60))
        : nil,
      schedule: schedule,
      attributes: attributes,
      stopIntent: nil,
      secondaryIntent: nil,
      sound: sound
    )
    _ = try await AlarmManager.shared.schedule(id: id, configuration: configuration)
  }
}

private extension Color {
  init(hex: String) {
    let value = UInt64(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0xc4a7e7
    self.init(
      red: Double((value >> 16) & 0xff) / 255,
      green: Double((value >> 8) & 0xff) / 255,
      blue: Double(value & 0xff) / 255
    )
  }
}
