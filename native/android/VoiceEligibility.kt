package com.diamondchat.voice

/**
 * Staged, platform-neutral gate for the Android adapter. These facts must be
 * supplied by real server membership verification and actual OS state.
 * No microphone, foreground service, assistant role or boot receiver is
 * registered by this file.
 */
data class VoiceEligibility(
    val installed: Boolean = false,
    val memberVerifiedByServer: Boolean = false,
    val nativeIdentityReady: Boolean = false,
    val optedIn: Boolean = false,
    val foreground: Boolean = false,
    val unlocked: Boolean = false,
    val micPermission: Boolean = false,
    val speechPermission: Boolean = false,
    val selectedDefaultAssistant: Boolean = false,
    val hardwareHotwordSupported: Boolean = false,
    val reviewedAssistantIntegration: Boolean = false,
    val systemInvoked: Boolean = false
) {
    enum class Invocation { DISABLED, FOREGROUND, SYSTEM_ASSISTANT_ONLY }
    fun invocation(): Invocation {
        if (!installed || !memberVerifiedByServer || !nativeIdentityReady ||
            !optedIn || !unlocked || !micPermission || !speechPermission) {
            return Invocation.DISABLED
        }
        if (foreground) return Invocation.FOREGROUND
        return if (selectedDefaultAssistant && hardwareHotwordSupported &&
            reviewedAssistantIntegration && systemInvoked) Invocation.SYSTEM_ASSISTANT_ONLY
        else Invocation.DISABLED
    }
}
