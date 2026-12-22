Pod::Spec.new do |s|
  s.name           = 'KinesisKdf'
  s.version        = '0.1.0'
  s.summary        = 'PBKDF2 di sistema per Kinesis'
  s.description    = 'PBKDF2-HMAC-SHA256 di sistema per derivare le chiavi dal codice di accesso'
  s.license        = 'UNLICENSED'
  s.author         = 'Kinesis'
  s.homepage       = 'https://github.com/SalvatMigliaccio/Kinesis'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
