import ActivityKit
import AlarmKit
import SwiftUI
import WidgetKit

// Same name as in the SoroiAlarm module. Live Activities match the attributes by type name.
struct SoroiAlarmMetadata: AlarmMetadata {}

@main
struct AlarmWidgetBundle: WidgetBundle {
  var body: some Widget {
    AlarmLiveActivity()
  }
}

/// AlarmKit needs this Live Activity for alarms with a countdown, which is how snooze works.
/// Without it the system may drop a snoozed alarm.
struct AlarmLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: AlarmAttributes<SoroiAlarmMetadata>.self) { context in
      HStack(spacing: 12) {
        Image(systemName: "alarm")
          .font(.title2)
          .foregroundStyle(context.attributes.tintColor)
        VStack(alignment: .leading, spacing: 2) {
          Text(title(context.attributes))
            .font(.headline)
          Text("Snoozed")
            .font(.subheadline)
            .foregroundStyle(.secondary)
        }
        Spacer()
        Remaining(state: context.state)
          .font(.system(.title, design: .monospaced))
          .foregroundStyle(context.attributes.tintColor)
      }
      .padding()
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Image(systemName: "alarm").foregroundStyle(context.attributes.tintColor)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Remaining(state: context.state).foregroundStyle(context.attributes.tintColor)
        }
        DynamicIslandExpandedRegion(.bottom) {
          Text(title(context.attributes))
        }
      } compactLeading: {
        Image(systemName: "alarm").foregroundStyle(context.attributes.tintColor)
      } compactTrailing: {
        Remaining(state: context.state)
          .frame(maxWidth: 56)
          .foregroundStyle(context.attributes.tintColor)
      } minimal: {
        Image(systemName: "alarm").foregroundStyle(context.attributes.tintColor)
      }
    }
  }

  private func title(_ attributes: AlarmAttributes<SoroiAlarmMetadata>) -> LocalizedStringResource {
    attributes.presentation.countdown?.title ?? attributes.presentation.alert.title
  }
}

struct Remaining: View {
  let state: AlarmPresentationState

  var body: some View {
    switch state.mode {
    case .countdown(let countdown):
      Text(countdown.fireDate, style: .timer)
        .monospacedDigit()
        .multilineTextAlignment(.trailing)
    case .paused:
      Text("Paused")
    default:
      EmptyView()
    }
  }
}
