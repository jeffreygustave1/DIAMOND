import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const css=read("diamond-gif-fit.css");
const prop=name=>Number(css.match(new RegExp("--diamondchat-logo-"+name+":([0-9.]+)"))?.[1]);
test("shared logo fit uses the animated alpha envelope rather than transparent canvas dimensions",()=>{
 const width=prop("source-width"),height=prop("source-height"),diameter=prop("fit-diameter"),radius=prop("alpha-radius");
 const artworkWidth=prop("alpha-right")-prop("alpha-left"),artworkHeight=prop("alpha-bottom")-prop("alpha-top");
 assert.ok(width>0&&height>0&&artworkWidth>0&&artworkHeight>0);
 assert.ok(2*radius<=diameter*.94+1e-6);
 assert.ok(Math.abs(prop("canvas-width")-100*width/diameter)<1e-5);
 assert.ok(Math.abs(prop("canvas-height")-100*height/diameter)<1e-5);
 for(const slot of [[35,35],[48,48],[58,58],[64,32],[32,64]]){
  const scale=Math.min(slot[0],slot[1])/diameter;
  assert.ok(2*radius*scale<=Math.min(...slot)*.94+1e-6);
 }
});
test("only semantic DiamondChat logo slots receive optical canvas fit; legacy Lounge radial stays contained",()=>{
 const optical=css.split("/* Optical content fit")[1];
 assert.match(optical,/data-diamondchat-logo-slot/);
 assert.match(optical,/\.gem,#send,#composeScreenShare/);
 assert.match(optical,/width:var\(--diamondchat-logo-canvas-width\)!important/);
 assert.match(optical,/height:var\(--diamondchat-logo-canvas-height\)!important/);
 assert.match(optical,/object-fit:contain!important/);
 assert.match(optical,/transform:translate\(-50%,-50%\)!important/);
 assert.doesNotMatch(optical,/default-server-ai-action >|scale\(/);
 assert.match(css,/default-server-action\.default-server-ai-action >[\s\S]*?transform:none!important/);
 assert.match(read(".github/workflows/build-brand-logo-fit.yml"),/diamondchat-original\.gif/);
 assert.doesNotMatch(read("scripts/build_brand_logo_fit.py"),/source\.save\(|\.resize\(/);
});
