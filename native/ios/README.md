# DiamondChat native iOS / iPadOS foundation

This is a signed-app source foundation, not a released App Store build.
It uses the same XcodeGen approach as DiamondSite's native iOS foundation.
Requires Xcode 15 or newer, XcodeGen and iOS/iPadOS 17+. On a Mac:

    cd native/ios
    xcodegen generate
    xcodebuild -project DiamondChat.xcodeproj -scheme DiamondChat \
      -sdk iphonesimulator -configuration Debug \
      -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build

A real-device install needs an Apple developer signing setup and a unique
registered bundle identifier. The project has no background audio entitlement
or microphone service. Siri must be enabled by the device owner, including
Allow Siri When Locked if the owner wants the debug local-time demo to run
locked. The debug local time example is not a production member question.
Test Siri invocation and lock behavior on a signed physical device.

Native member Identity exchange is not implemented: voice is disabled and no
member question is transmitted. The foreground listener is actual Speech
framework code, but only runs when a future verified native member session and
explicit opt-in are both present. It uses on-device recognition only, releases
the microphone on interrupt, background, lock, stop or disappearance, and
never auto-submits the transcript. The current web login cannot safely serve
as native credential or read-only Siri API. See ../VOICE-CAPABILITIES.md.
