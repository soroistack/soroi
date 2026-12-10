/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: "widget",
  name: "AlarmWidget",
  displayName: "Clock",
  icon: "../../assets/icon.png",
  frameworks: ["SwiftUI", "WidgetKit", "ActivityKit", "AlarmKit"],
  deploymentTarget: "26.0",
  bundleIdentifier: ".alarmwidget",
};
