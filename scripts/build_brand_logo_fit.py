#!/usr/bin/env python3
"""Derive CSS optical-fit ratios from every frame of the canonical animated GIF.

The artwork bytes, palette, timing, loop and frame composition are never changed.
An envelope centered on the original canvas includes every nontransparent pixel
edge, plus 6% circular breathing room. This guarantees safe fit even in round
buttons and respects arbitrary responsive slot dimensions.
"""
import argparse
from math import ceil, hypot
from pathlib import Path
import re
from PIL import Image, ImageSequence

ROOT=Path(__file__).resolve().parent.parent
START="/* BEGIN GENERATED DIAMONDCHAT LOGO FIT"
END="/* END GENERATED DIAMONDCHAT LOGO FIT */"
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true",help="Verify the committed metadata without writing.")
args=p.parse_args()

source=Image.open(ROOT/"diamondchat-original.gif")
w,h=source.size
cx,cy=w/2,h/2
all_bounds=[]
radius=0.0
for frame in ImageSequence.Iterator(source):
    alpha=frame.convert("RGBA").getchannel("A")
    bbox=alpha.getbbox()
    if bbox is None:
        continue
    all_bounds.append(bbox)
    for y in range(bbox[1],bbox[3]):
        row=alpha.crop((0,y,w,y+1)).getbbox()
        if row is None:
            continue
        # Include pixel edges, not just centers. The furthest opaque pixel
        # in each row must lie at its leftmost or rightmost edge.
        dx=max(abs(row[0]-cx),abs(row[2]-cx))
        dy=max(abs(y-cy),abs(y+1-cy))
        radius=max(radius,hypot(dx,dy))
if not all_bounds or radius<=0:
    raise SystemExit("Cannot measure the canonical DiamondChat artwork; refusing to overwrite fit metadata.")
l,t,r,b=min(a[0] for a in all_bounds),min(a[1] for a in all_bounds),max(a[2] for a in all_bounds),max(a[3] for a in all_bounds)
diameter=ceil(2*radius/.94)
block=f"""/* BEGIN GENERATED DIAMONDCHAT LOGO FIT
   All frames of diamondchat-original.gif; 6% radial breathing room.
   The artwork is never cropped or re-encoded. Run scripts/build_brand_logo_fit.py. */
:root{{
  --diamondchat-logo-source-width:{w};
  --diamondchat-logo-source-height:{h};
  --diamondchat-logo-alpha-left:{l};
  --diamondchat-logo-alpha-top:{t};
  --diamondchat-logo-alpha-right:{r};
  --diamondchat-logo-alpha-bottom:{b};
  --diamondchat-logo-alpha-radius:{radius:.6f};
  --diamondchat-logo-fit-diameter:{diameter};
  --diamondchat-logo-canvas-width:{100*w/diameter:.6f}%;
  --diamondchat-logo-canvas-height:{100*h/diameter:.6f}%;
}}
{END}"""
css=ROOT/"diamond-gif-fit.css"
previous=css.read_text()
if previous.count(START)!=1 or previous.count(END)!=1:
    raise SystemExit("Missing or ambiguous generated CSS metadata block.")
updated=re.sub(re.escape(START)+r"[\s\S]*?"+re.escape(END),lambda _:block,previous,count=1)
if args.check:
    if updated!=previous:
        raise SystemExit("DiamondChat optical-fit metadata is stale. Regenerate it from the original GIF.")
else:
    if updated!=previous:
        css.write_text(updated)
print(f"Verified {source.n_frames} animation frames: alpha union {(l,t,r,b)}, safe diameter {diameter}px, source {w}×{h}.")
