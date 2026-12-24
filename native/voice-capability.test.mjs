import assert from "node:assert/strict";
import { test } from "node:test";
import { voiceCapability } from "./voice-capability.mjs";
const allowed = {
  installed: true, serverVerifiedMember: true, optedIn: true,
  foreground: true, microphonePermission: true, speechPermission: true,
  nativeIdentityReady: true, deviceUnlocked: true, deviceAwake: true,
  trayIndicatorVisible: true
};
test("guest denied for every platform even with all OS capabilities", () => {
  for (const platform of ["pwa","ios","ipados","android","windows","macos","linux","unknown"]) {
    assert.equal(voiceCapability({...allowed, platform, serverVerifiedMember:false}).mayRequestAI,false);
  }
});
test("PWA installed and foreground only", () => {
  assert.equal(voiceCapability({...allowed,platform:"pwa"}).mode,"foreground");
  assert.equal(voiceCapability({...allowed,platform:"pwa",foreground:false}).mayRequestAI,false);
  assert.equal(voiceCapability({...allowed,platform:"pwa",installed:false}).mayRequestAI,false);
});
test("OS shortcuts require local unlock and verified native identity", () => {
  assert.equal(voiceCapability({...allowed,platform:"ios",deviceUnlocked:false}).mayRequestAI,false);
  assert.equal(voiceCapability({...allowed,platform:"ipados",nativeIdentityReady:false}).mayRequestAI,false);
  assert.equal(voiceCapability({...allowed,platform:"ios",foreground:false}).mayRequestAI,false);
  assert.equal(voiceCapability({...allowed,platform:"ios",foreground:false,systemInvoked:true}).mode,"os-invoked-shortcut-only");
});
test("Android cannot silently use a background microphone", () => {
  assert.equal(voiceCapability({...allowed,platform:"android",foreground:false}).mayRequestAI,false);
  assert.equal(voiceCapability({...allowed,platform:"android",foreground:false,defaultAssistantSelected:true,hardwareHotwordSupported:true,backgroundAssistantReviewed:false}).mayRequestAI,false);
  assert.equal(voiceCapability({...allowed,platform:"android",foreground:false,defaultAssistantSelected:true,hardwareHotwordSupported:true,backgroundAssistantReviewed:true,systemInvoked:true}).mode,"system-assistant-invoked-only");
});
test("desktop requires permission, active tray and awake unlocked device", () => {
  for (const platform of ["windows","macos","linux"]) {
    assert.equal(voiceCapability({...allowed,platform}).mayRequestAI,true);
    assert.equal(voiceCapability({...allowed,platform,deviceAwake:false}).mayRequestAI,false);
    assert.equal(voiceCapability({...allowed,platform,deviceUnlocked:false}).mayRequestAI,false);
    assert.equal(voiceCapability({...allowed,platform,trayIndicatorVisible:false}).mayRequestAI,false);
  }
});
test("unsupported, opt-out and denied permissions fail closed", () => {
  assert.equal(voiceCapability({...allowed,platform:"unknown"}).mayRequestAI,false);
  assert.equal(voiceCapability({...allowed,platform:"pwa",optedIn:false}).mayRequestAI,false);
  assert.equal(voiceCapability({...allowed,platform:"android",microphonePermission:false}).mayRequestAI,false);
});
