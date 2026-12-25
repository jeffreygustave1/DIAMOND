import AppIntents
import Foundation

struct AskDiamondIntent: AppIntent {
    static let title: LocalizedStringResource = "Ask Diamond"
    static let description = IntentDescription("A member-authorized DiamondChat question.")
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication

    @Parameter(title: "Question")
    var question: String

    func perform() async throws -> some IntentResult & ProvidesDialog {
        // The existing web endpoint uses HttpOnly session cookies and may
        // write history/memory. Do not call it from a native member intent.
        // Secure native identity + dedicated read-only endpoint are required.
        return .result(dialog: "Sign in to DIAMOND. Native member questions are not connected yet.")
    }
}

#if DEBUG
// This debug-only demonstration answers actual device time without network,
// account data or microphone. It is not DiamondChat member AI and must not
// ship as a guest bypass. Siri lock-screen availability is device policy.
struct DiamondDeviceTimeDemoIntent: AppIntent {
    static let title: LocalizedStringResource = "Diamond Device Time Demo"
    static let description = IntentDescription("Local device-time invocation test.")
    static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let time = DateFormatter.localizedString(from: Date(), dateStyle: .none, timeStyle: .short)
        return .result(dialog: "The device time is \(time).")
    }
}
#endif

struct DiamondShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AskDiamondIntent(),
            phrases: ["Ask \(.applicationName)"],
            shortTitle: "Ask Diamond",
            systemImageName: "diamond"
        )
        #if DEBUG
        AppShortcut(
            intent: DiamondDeviceTimeDemoIntent(),
            phrases: ["Device time demo with \(.applicationName)"],
            shortTitle: "Device Time Demo",
            systemImageName: "clock"
        )
        #endif
    }
}
