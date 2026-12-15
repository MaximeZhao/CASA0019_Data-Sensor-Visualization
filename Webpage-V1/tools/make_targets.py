"""Turn every printed card into an 8th Wall image target (workshop 03 method),
and collect them into public/targets/image-targets.json for the website.

It runs the official CLI  `npx @8thwall/image-target-cli@latest`  once per card
and types the same answers you would type by hand:
    path of the card -> 1 (flat) -> y (default crop) -> output folder -> name

Usage (after python tools/make_cards.py):
    python tools/make_targets.py                 # all cards in print/
    python tools/make_targets.py node3 node7     # only these cards
"""
import glob
import json
import os
import shutil
import subprocess
import sys

PRINT = "print"
OUT = "public/targets"
WORK = "image-targets-cli"          # everything the CLI writes (not used by the site)

names = sys.argv[1:] or sorted(
    (os.path.splitext(os.path.basename(p))[0] for p in glob.glob(f"{PRINT}/node*.jpg")),
    key=lambda n: int(n.replace("node", "")))
if not names:
    sys.exit("No cards in print/. Run python tools/make_cards.py first.")

os.makedirs(OUT, exist_ok=True)
os.makedirs(WORK, exist_ok=True)
for name in names:
    answers = f"{PRINT}/{name}.jpg\n1\ny\n{WORK}\n{name}\n"
    print(f"--- {name}: running the 8th Wall image-target CLI ...")
    r = subprocess.run("npx -y @8thwall/image-target-cli@latest", input=answers, text=True,
                       shell=True, capture_output=True)
    if not os.path.exists(f"{WORK}/{name}.json"):
        print(r.stdout, r.stderr)
        sys.exit(f"The CLI did not make {name}. Try it by hand: npx @8thwall/image-target-cli@latest")
    shutil.copy(f"{WORK}/{name}_luminance.jpg", f"{OUT}/{name}_luminance.jpg")

# Collect ALL targets made so far (also ones from earlier runs) in card order
targets = []
for path in sorted(glob.glob(f"{WORK}/node*.json"), key=lambda p: int(os.path.basename(p)[4:-5])):
    t = json.load(open(path, encoding="utf-8"))
    targets.append({
        "imagePath": f"targets/{t['name']}_luminance.jpg",   # where the site finds it
        "metadata": t["metadata"],
        "name": t["name"],
        "type": t["type"],
        "properties": t["properties"],
    })
with open(f"{OUT}/image-targets.json", "w", encoding="utf-8") as f:
    json.dump(targets, f, indent=2)

# old targets from the 3-site version are no longer needed
for old in glob.glob(f"{OUT}/site*_luminance.jpg"):
    os.remove(old)
print(f"wrote {OUT}/image-targets.json with {len(targets)} targets: " + ", ".join(t["name"] for t in targets))