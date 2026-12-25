import test from "node:test";
import assert from "node:assert/strict";
import {askDiamondSupport} from "../functions/_shared-assistant.js";
const privateUrl="https://diamond-core-internal/support";
test("DiamondChat adapter sends only role-scoped text and fails closed on old core without verified role marker",async()=>{let upstream;const env={ASSISTANT:{fetch:async(url,init)=>{upstream={url,init};return Response.json({answer:"old core"})}}};assert.equal((await askDiamondSupport(env,{message:"hi",history:[]})).status,503);assert.equal(upstream.url,privateUrl);assert.equal(upstream.init.headers["x-diamond-support-surface"],"diamondchat");assert.deepEqual(JSON.parse(upstream.init.body),{message:"hi",history:[]});assert.equal((await askDiamondSupport({},{})).status,503)});
