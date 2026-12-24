import AVFoundation
import Speech
import SwiftUI
import UIKit

@MainActor
final class ForegroundVoiceController: ObservableObject {
    @Published private(set) var listening = false
    @Published private(set) var transcript = ""
    @Published private(set) var status = "Voice is off."
    private let engine = AVAudioEngine()
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var tapInstalled = false
    private var audioSessionActive = false
    private var generation = UUID()

    private var permittedInForeground: Bool {
        NativeMemberIdentity.canUseVoice &&
        UIApplication.shared.applicationState == .active
    }

    func start(optedIn: Bool) async {
        guard optedIn, permittedInForeground else {
            status = NativeMemberIdentity.unavailableMessage
            return
        }
        stop()
        let starting = generation
        let speechAuthorization = await withCheckedContinuation {
            (continuation: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
            SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0) }
        }
        guard speechAuthorization == .authorized, generation == starting,
              permittedInForeground else {
            status = "Speech permission or foreground member session unavailable."
            return
        }
        let microphoneGranted = await AVAudioApplication.requestRecordPermission()
        guard microphoneGranted, generation == starting, permittedInForeground else {
            status = "Microphone access or foreground member session unavailable."
            return
        }
        guard let speech = SFSpeechRecognizer(locale: Locale.current),
              speech.isAvailable, speech.supportsOnDeviceRecognition else {
            status = "On-device speech recognition is unavailable on this device."
            return
        }
        recognizer = speech
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: [])
            try session.setActive(true)
            audioSessionActive = true
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.channelCount > 0, format.sampleRate > 0 else {
                stop()
                status = "No microphone input available."
                return
            }
            let buffer = SFSpeechAudioBufferRecognitionRequest()
            buffer.requiresOnDeviceRecognition = true
            buffer.shouldReportPartialResults = true
            request = buffer
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { pcm, _ in
                buffer.append(pcm)
            }
            tapInstalled = true
            transcript = ""
            task = speech.recognitionTask(with: buffer) { [weak self] result, error in
                let text = result?.bestTranscription.formattedString
                let completed = result?.isFinal == true || error != nil
                Task { @MainActor in
                    guard let self, self.generation == starting else { return }
                    if let text { self.transcript = text }
                    if completed {
                        self.stop()
                        self.status = "Voice ended. Review your transcript."
                    }
                }
            }
            engine.prepare()
            try engine.start()
            listening = true
            status = "Listening on-device. No transcript is submitted automatically."
        } catch {
            stop()
            status = "Microphone could not start."
        }
    }

    func stop() {
        // Invalidates requests waiting on permission and previous callbacks.
        generation = UUID()
        if engine.isRunning { engine.stop() }
        if tapInstalled {
            engine.inputNode.removeTap(onBus: 0)
            tapInstalled = false
        }
        request?.endAudio()
        task?.cancel()
        request = nil
        task = nil
        recognizer = nil
        if audioSessionActive {
            try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
            audioSessionActive = false
        }
        listening = false
        status = "Voice is off."
    }

    func resetTranscript() {
        stop()
        transcript = ""
    }
}
