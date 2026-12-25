import AVFoundation
import SwiftUI
import UIKit

@main
struct DiamondChatApp: App {
    var body: some Scene {
        WindowGroup {
            WorkspaceView()
        }
    }
}

@MainActor
struct WorkspaceView: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var voice = ForegroundVoiceController()
    @AppStorage("memberVoiceOptIn") private var voiceOptIn = false
    private let web = URL(string: "https://diamondchat.pages.dev/")!

    var body: some View {
        NavigationStack {
            Form {
                Section("Account") {
                    Text(NativeMemberIdentity.unavailableMessage)
                    Link("Open DIAMOND account workspace", destination: web)
                    Text("This browser link does not enroll native member voice. A secure native sign-in connection is still required.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                Section("Voice") {
                    Toggle("Allow member voice while app is open", isOn: $voiceOptIn)
                        .disabled(!NativeMemberIdentity.canUseVoice)
                    Button(voice.listening ? "Stop listening" : "Start listening") {
                        if voice.listening { voice.stop() }
                        else { Task { await voice.start(optedIn: voiceOptIn) } }
                    }.disabled(!NativeMemberIdentity.canUseVoice || !voiceOptIn)
                    Text(voice.status)
                    if !voice.transcript.isEmpty {
                        Text(voice.transcript)
                        Button("Clear transcript") { voice.resetTranscript() }
                    }
                    Text("The microphone is never used in the background. Siri presence when locked depends on system settings and member questions require unlock.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                Section("Siri & Shortcuts") {
                    Text("Ask Diamond is a staged shortcut. It will not submit a question without a verified native member session.")
                    #if DEBUG
                    Text("Debug only: the device-time demo uses the local clock to test OS invocation. It does not access DiamondChat AI.")
                    #endif
                }
            }
            .navigationTitle("DiamondChat")
        }
        .onChange(of: scenePhase) { _, phase in
            if phase != .active { voice.resetTranscript() }
        }
        .onChange(of: voiceOptIn) { _, enabled in
            if !enabled { voice.resetTranscript() }
        }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { _ in
            voice.resetTranscript()
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willResignActiveNotification)) { _ in
            voice.resetTranscript()
        }
        .onDisappear { voice.resetTranscript() }
    }
}
