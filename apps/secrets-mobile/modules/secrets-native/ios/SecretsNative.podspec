Pod::Spec.new do |s|
  s.name           = 'SecretsNative'
  s.version        = '0.1.0'
  s.summary        = 'Argon2id, clipboard and autofill for Soroi Secrets'
  s.description    = 'Argon2id, clipboard and autofill for Soroi Secrets'
  s.license        = 'MIT'
  s.author         = 'Soroi'
  s.homepage       = 'https://soroi.dev'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,c,swift}'
  s.public_header_files = 'argon2/argon2.h'
  s.frameworks = 'AuthenticationServices', 'LocalAuthentication', 'Security'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule',
    # One lane is enough (p = 1). The reference code then needs no pthreads.
    'GCC_PREPROCESSOR_DEFINITIONS' => '$(inherited) ARGON2_NO_THREADS=1'
  }
end
