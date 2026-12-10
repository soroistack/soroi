Pod::Spec.new do |s|
  s.name           = 'SoroiAlarm'
  s.version        = '0.1.0'
  s.summary        = 'Alarms for Soroi Clock'
  s.description    = 'Schedules alarms with AlarmKit.'
  s.author         = ''
  s.homepage       = 'https://soroi.dev'
  s.platforms      = { :ios => '26.0' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AlarmKit', 'ActivityKit', 'AVFoundation', 'SwiftUI'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
  # Plain resources land in the main app bundle, where AlarmKit looks for named sounds.
  s.resources = "Sounds/*.wav"
end
