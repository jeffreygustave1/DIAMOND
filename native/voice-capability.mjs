// Evaluate only facts from trusted runtime and server session verification.
// This is a UI/product capability contract, not a server authentication check.
export function voiceCapability({
  platform, installed = false, serverVerifiedMember = false,
  optedIn = false, foreground = false, microphonePermission = false,
  speechPermission = false, nativeIdentityReady = false,
  deviceUnlocked = false, deviceAwake = false,
  defaultAssistantSelected = false, hardwareHotwordSupported = false,
  backgroundAssistantReviewed = false, trayIndicatorVisible = false,
  systemInvoked = false
} = {}) {
  const deny = reason => ({ mode: "unavailable", reason, mayRequestAI: false });
  if (!installed) return deny("install-required");
  if (serverVerifiedMember !== true) return deny("member-sign-in-required");
  if (optedIn !== true) return deny("explicit-opt-in-required");
  if (platform === "pwa") {
    if (!foreground) return deny("foreground-required");
    if (!microphonePermission || !speechPermission) return deny("permission-required");
    return { mode: "foreground", mayRequestAI: true };
  }
  // Native adapters must be separately signed into the member API.
  if (nativeIdentityReady !== true) return deny("native-identity-not-ready");
  if (platform === "ios" || platform === "ipados") {
    if (!deviceUnlocked) return deny("siri-member-unlock-required");
    if (!foreground) return systemInvoked === true
      ? { mode: "os-invoked-shortcut-only", mayRequestAI: true }
      : deny("os-invocation-required");
    if (!microphonePermission || !speechPermission) return deny("permission-required");
    return { mode: "foreground", mayRequestAI: true };
  }
  if (platform === "android") {
    if (!deviceUnlocked) return deny("member-unlock-required");
    if (!microphonePermission || !speechPermission) return deny("permission-required");
    if (foreground) return { mode: "foreground", mayRequestAI: true };
    if (defaultAssistantSelected && hardwareHotwordSupported && backgroundAssistantReviewed && systemInvoked === true) {
      return { mode: "system-assistant-invoked-only", mayRequestAI: true };
    }
    return deny("android-background-not-supported");
  }
  if (["windows", "macos", "linux"].includes(platform)) {
    if (!deviceAwake || !deviceUnlocked) return deny("awake-unlocked-required");
    if (!microphonePermission || !speechPermission) return deny("permission-required");
    if (!trayIndicatorVisible) return deny("visible-indicator-required");
    return { mode: "opt-in-awake-listener", mayRequestAI: true };
  }
  return deny("unsupported-platform");
}
