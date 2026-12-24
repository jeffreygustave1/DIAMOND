#!/usr/bin/env python3
"""Derive lightweight square animated tab art from canonical GIF, all-frame alpha fit."""
import os
from math import hypot
from PIL import Image, ImageSequence
source_path=os.environ["DIAMOND_SOURCE"]
output_path=os.environ["DIAMOND_TAB_OUTPUT"]
source=Image.open(source_path)
width,height=source.size
frames=[];durations=[];radius=0.0
for frame in ImageSequence.Iterator(source):
 rgba=frame.convert("RGBA");alpha=rgba.getchannel("A");bbox=alpha.getbbox()
 if bbox:
  for y in range(bbox[1],bbox[3]):
   row=alpha.crop((0,y,width,y+1)).getbbox()
   if row:radius=max(radius,hypot(max(abs(row[0]-width/2),abs(row[2]-width/2)),max(abs(y-height/2),abs(y+1-height/2))))
 frames.append(rgba);durations.append(frame.info.get("duration",source.info.get("duration",80)))
if not frames or radius<=0:raise SystemExit("Cannot measure animated tab artwork")
# A 128px animated favicon is sufficient for tabs; retain every frame and timing.
# Reserve 6% circular breathing room plus 1.5 pixels for resampling/rounding.
SIZE=128;scale=(SIZE*.94/2-1.5)/radius
target=(max(1,round(width*scale)),max(1,round(height*scale)))
prepared=[]
for frame in frames:
 resized=frame.resize(target,Image.Resampling.LANCZOS)
 canvas=Image.new("RGBA",(SIZE,SIZE),(0,0,0,0))
 canvas.paste(resized,((SIZE-resized.width)//2,(SIZE-resized.height)//2))
 alpha=canvas.getchannel("A")
 indexed=canvas.convert("RGB").quantize(colors=95,method=Image.Quantize.MEDIANCUT)
 indexed.paste(255,mask=alpha.point(lambda a:255 if a<128 else 0));indexed.info["transparency"]=255;prepared.append(indexed)
os.makedirs(os.path.dirname(output_path) or ".",exist_ok=True)
prepared[0].save(output_path,format="GIF",save_all=True,append_images=prepared[1:],duration=durations,loop=source.info.get("loop",0),disposal=2,transparency=255,optimize=False)
check=Image.open(output_path)
if check.size!=(SIZE,SIZE) or check.n_frames!=len(prepared):raise SystemExit("Optimized animated favicon failed verification")
actual=0.0;actual_durations=[]
for f in ImageSequence.Iterator(check):
 actual_durations.append(f.info.get("duration",0));a=f.convert("RGBA").getchannel("A");b=a.getbbox()
 if b:
  for y in range(b[1],b[3]):
   row=a.crop((0,y,SIZE,y+1)).getbbox()
   if row:actual=max(actual,hypot(max(abs(row[0]-SIZE/2),abs(row[2]-SIZE/2)),max(abs(y-SIZE/2),abs(y+1-SIZE/2))))
if actual>SIZE*.94/2 or actual_durations!=durations:raise SystemExit("Animated favicon circular fit or timing failed verification")
print(f"Built {output_path}: {check.n_frames} frames; safe alpha radius {actual:.2f}/{SIZE*.94/2:.2f}, {sum(actual_durations)} ms")
