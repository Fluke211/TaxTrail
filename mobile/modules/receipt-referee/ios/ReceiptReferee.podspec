require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'ReceiptReferee'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = package['description']
  s.license        = package['license']
  s.author         = 'TaxTrail'
  s.homepage       = 'https://taxtrail.app'
  # The app supports iOS 15.1. Apple's model needs iOS 26, so every use of it
  # is behind `#available`, and the framework must be WEAK-linked or the app
  # would refuse to launch on anything older. The compile preflight checks the
  # built binary for exactly that (.github/workflows/ios-compile.yml).
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Only when the SDK on the build machine has the framework. An older Xcode
  # does not, and asking the linker for a framework that is not there fails the
  # build even for a weak link. The Swift side is behind
  # `#if canImport(FoundationModels)` for the same reason, so on an older Xcode
  # the referee compiles to "not in this build" rather than breaking it.
  sdk = `xcrun --sdk iphoneos --show-sdk-path 2>/dev/null`.strip
  if !sdk.empty? && File.exist?(File.join(sdk, 'System/Library/Frameworks/FoundationModels.framework'))
    s.weak_frameworks = 'FoundationModels'
  end

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
