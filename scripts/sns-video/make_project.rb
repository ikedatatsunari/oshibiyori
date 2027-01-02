# 操作の台本（uitest/）だけの Xcode プロジェクトを作る。アプリのプロジェクトには手を入れない。
# 作り直すとき: gem install xcodeproj（CocoaPods の部品、MIT）→ ruby make_project.rb。できた物はコミットしてある
require 'xcodeproj'
Dir.chdir(__dir__)
pr = Xcodeproj::Project.new('uitest/SNS.xcodeproj')
t = pr.new_target(:ui_test_bundle, 'SNSUITests', :ios, '17.0')
f = pr.new_group('Sources', '.').new_file('SNSUITests.m')
t.add_file_references([f])
t.build_configurations.each do |c|
  c.build_settings.merge!(
    'PRODUCT_BUNDLE_IDENTIFIER' => 'jp.oshikinenbi.snsuitests',
    'PRODUCT_NAME' => '$(TARGET_NAME)', 'GENERATE_INFOPLIST_FILE' => 'YES', 'USES_XCTRUNNER' => 'YES',
    'CLANG_ENABLE_OBJC_ARC' => 'YES', 'CLANG_ENABLE_MODULES' => 'YES', 'TARGETED_DEVICE_FAMILY' => '1',
    'CODE_SIGN_STYLE' => 'Manual', 'CODE_SIGN_IDENTITY' => '-', 'CODE_SIGN_IDENTITY[sdk=iphoneos*]' => '-', 'DEVELOPMENT_TEAM' => '',
    'ONLY_ACTIVE_ARCH' => 'YES', 'SUPPORTED_PLATFORMS' => 'iphonesimulator', 'SDKROOT' => 'iphoneos'
  )
  c.build_settings.delete('TEST_TARGET_NAME')
end
# Foundation などは Xcode が自分でつなぐ。SDK の版を書いた参照は、版が替わると見つからないので消す
t.frameworks_build_phase.clear
pr.files.select { |x| x.path.to_s.end_with?('.framework') }.each(&:remove_from_project)
pr.save
s = Xcodeproj::XCScheme.new
s.add_build_target(t)
s.add_test_target(t)
s.test_action.build_configuration = 'Debug'
s.save_as(pr.path, 'SNS', true)
