"""Ace's voice: Kokoro speech model, George with a little Fable, plus the butler sound. Used for the recordings and by the live service."""
import os, re, threading, numpy as np, sherpa_onnx, lameenc
from scipy.signal import lfilter
from num2words import num2words
SR = 24000
NAMES = {'mia': 'm \u02c8 i \u02d0 \u0259'}   # how the family says its names, in speech symbols: Mia is MEE-uh
def words(n): return num2words(int(n), lang='en_GB').replace(',', '')
def say(t):  # numbers written the way a person says them
    t = t.replace('&', 'and').replace('US ', 'U S ')
    t = re.sub(r'\$([\d,]+)', lambda x: words(x.group(1).replace(',', '')) + ' dollars', t)
    t = re.sub(r'\b((?:1[0-9]|20)\d0)s\b', lambda x: ('two thousands' if x.group(1) == '2000' else num2words(int(x.group(1)), to='year')[:-1] + 'ies' if x.group(1)[2] not in '01' else num2words(int(x.group(1)), to='year') + 's'), t)
    t = re.sub(r'\b\d{1,3}(?:,\d{3})+\b', lambda x: words(x.group(0).replace(',', '')), t)
    if not re.fullmatch(r'(and )?\d+0,', t): t = re.sub(r'\b(1[1-9]\d\d|20[0-3]\d)\b(?! points)', lambda x: num2words(int(x.group(1)), to='year'), t)
    t = re.sub(r'\b\d+(?:st|nd|rd|th)\b', lambda x: num2words(int(re.match(r'\d+', x.group(0)).group(0)), to='ordinal'), t)
    t = re.sub(r'\b(\d+)\.(\d+)\b', lambda x: words(x.group(1)) + ' point ' + ' '.join(words(d) for d in x.group(2)), t)
    return re.sub(r'\d{1,9}', lambda x: words(x.group(0)), t)
def _eq(x, f, q, g):
    A = 10**(g/40); w = 2*np.pi*f/SR; a = np.sin(w)/(2*q); c = np.cos(w)
    b = np.array([1+a*A, -2*c, 1-a*A]); d = np.array([1+a/A, -2*c, 1-a/A]); return lfilter(b/d[0], d/d[0], x)
def _butler(x):  # warmer low end, a touch of clarity, a small wood-panelled room
    x = _eq(_eq(x, 170, 1, 3.0), 3200, 1.2, 1.5); y = np.concatenate([x*0.95, np.zeros(1100)])
    for ms, g in ((28, .09), (43, .06)): n = int(SR*ms/1000); y[n:n+len(x)] += g*x
    return np.tanh(y*1.705)/1.1
class Voice:
    def __init__(self, m, threads=1):
        raw = np.fromfile(m + '/voices.bin', dtype=np.float32); v = raw.reshape(54, raw.size//54).copy(); v[31] = 0.65*v[26] + 0.35*v[25]
        mix = '/tmp/ace_voices_%d.bin' % os.getpid(); v.tofile(mix)
        lex = '/tmp/ace_words_%d.txt' % os.getpid(); base = open(m + '/lexicon-gb-en.txt', encoding='utf8').read()
        open(lex, 'w', encoding='utf8').write(''.join('%s %s\n' % x for x in NAMES.items()) + ''.join(l + '\n' for l in base.split('\n') if l and l.split(' ')[0] not in NAMES)); self.lock = threading.Lock()
        self.t = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
            model=m+'/model.onnx', voices=mix, tokens=m+'/tokens.txt', data_dir=m+'/espeak-ng-data', dict_dir=m+'/dict', lexicon=lex), num_threads=threads)))
    def mp3(self, text, speed=0.98):
        """one sentence as MP3 bytes, or None when nothing came out"""
        with self.lock: x = np.array(self.t.generate(say(text), sid=31, speed=speed).samples, dtype=np.float64)
        k = np.where(np.abs(x) > 0.012)[0]
        if not len(k): return None
        x = x[max(0, k[0]-240):k[-1]+720]
        if len(x) < 1200: return None
        x[:120] *= np.linspace(0, 1, 120); x[-480:] *= np.linspace(1, 0, 480)
        e = lameenc.Encoder(); e.set_bit_rate(48); e.set_in_sample_rate(SR); e.set_channels(1); e.set_quality(5); e.silence()
        return bytes(e.encode((np.clip(_butler(x), -1, 1)*32000).astype(np.int16).tobytes()) + e.flush())
