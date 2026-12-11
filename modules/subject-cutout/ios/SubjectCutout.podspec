Pod::Spec.new do |s|
  s.name           = 'SubjectCutout'
  s.version        = '1.0.0'
  s.summary        = 'Lift the main subject out of a photo with Apple Vision'
  s.description    = 'Uses VNGenerateForegroundInstanceMaskRequest (iOS 17+) to cut out people, characters and objects.'
  s.author         = ''
  s.homepage       = 'https://oshibiyori.netlify.app'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
end
