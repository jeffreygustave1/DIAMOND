import Foundation

/// Native identity is deliberately fail-closed until the shared DIAMOND
/// server offers a verified PKCE exchange and scoped read-only question API.
/// Never promote a user-selected switch, arbitrary token, or WebView cookie
/// to a verified member. No credential is collected or fabricated here.
enum NativeMemberIdentity {
    static var canUseVoice: Bool { false }
    static var unavailableMessage: String {
        "Sign in to DIAMOND. Native member voice access is not connected yet."
    }
}
