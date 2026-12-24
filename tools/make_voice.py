"""Records Ace's lines in advance. Free, runs offline.
usage: make_voice.py lines.json out_dir part of model_dir   (needs sherpa-onnx, scipy, lameenc, num2words and the Kokoro v1.0 model)"""
import sys, json, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../server'))
from butler import Voice
src, out, part, of, m = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
v = Voice(m); jobs = json.load(open(src))[part::of]
for i, j in enumerate(jobs):
    d = os.path.join(out, j['id'][:2]); f = os.path.join(d, j['id'] + '.mp3')
    if os.path.exists(f): continue
    b = v.mp3(j['t'])
    if not b: print('SILENT', j['t'], flush=True); continue
    os.makedirs(d, exist_ok=True); open(f + '.tmp', 'wb').write(b); os.replace(f + '.tmp', f)
    if i % 200 == 0: print(part, i, len(jobs), flush=True)
