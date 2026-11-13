import sys
from PIL import Image, ImageDraw
def icon(size, path):
    img = Image.new("RGB", (size, size), (22, 101, 52)); d = ImageDraw.Draw(img); s = size
    pad = int(s * 0.22)                       # keep the artwork inside the maskable safe zone
    d.ellipse([pad, pad, s - pad, s - pad], fill=(240, 253, 244))
    leaf = [(s*0.30, s*0.68), (s*0.34, s*0.40), (s*0.52, s*0.28), (s*0.70, s*0.32), (s*0.66, s*0.58), (s*0.46, s*0.72)]
    d.polygon(leaf, fill=(22, 163, 74)); d.line([(s*0.32, s*0.70), (s*0.62, s*0.38)], fill=(240, 253, 244), width=max(2, s//64))
    img.save(path)
icon(192, sys.argv[1] + "/icon-192.png"); icon(512, sys.argv[1] + "/icon-512.png")