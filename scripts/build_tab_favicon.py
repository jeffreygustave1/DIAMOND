#!/usr/bin/env python3
import os
from PIL import Image, ImageSequence
source_path=os.environ["DIAMOND_SOURCE"]; output_path=os.environ["DIAMOND_TAB_OUTPUT"]
source=Image.open(source_path); width,height=source.size
crop_w=max(1,round(width*.50)); crop_h=max(1,round(height*.44))
left=(width-crop_w)//2; top=(height-crop_h)//2; right=left+crop_w; bottom=top+crop_h
frames=[]; durations=[]
for frame in ImageSequence.Iterator(source):
 rgba=frame.convert("RGBA").crop((left,top,right,bottom))
 rgba.thumbnail((232,232),Image.Resampling.LANCZOS)
 canvas=Image.new("RGBA",(256,256),(0,0,0,0)); canvas.alpha_composite(rgba,((256-rgba.width)//2,(256-rgba.height)//2))
 frames.append(canvas); durations.append(frame.info.get("duration",source.info.get("duration",80)))
if not frames: raise SystemExit("The source GIF contains no frames")
prepared=[]
for canvas in frames:
 rgb=canvas.convert("RGB").quantize(colors=255,method=Image.Quantize.MEDIANCUT); palette=rgb.getpalette() or [0]*768
 alpha=[p[3] for p in canvas.getdata()]; indexed=Image.new("P",(256,256))
 indexed.putdata([0 if a<128 else min(255,p+1) for p,a in zip(rgb.getdata(),alpha)])
 indexed.putpalette([0,0,0]+palette[:765]); prepared.append(indexed)
os.makedirs(os.path.dirname(output_path) or ".",exist_ok=True)
prepared[0].save(output_path,format="GIF",save_all=True,append_images=prepared[1:],duration=durations,loop=source.info.get("loop",0),disposal=2,transparency=0,optimize=True)
check=Image.open(output_path)
if check.size!=(256,256) or getattr(check,"n_frames",1)!=len(prepared): raise SystemExit("Optimized GIF verification failed")
print(f"Built {output_path}: {len(prepared)} frames; centered crop {crop_w}x{crop_h}")
