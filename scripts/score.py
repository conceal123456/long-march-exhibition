"""Render the six movements of the original exhibition score. Run from project root."""
import json
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
import soundfile as sf

SR = 32000
R = np.random.default_rng(1934)
TAU = 2*np.pi
lengths = [float(c['duration']) + tail for c,tail in zip(
    json.loads(Path('src/data/exactSubtitles.json').read_text('utf8')).values(),
    [1.6,1.8,1.6,1.6,1.6,2.4])]
out = np.zeros((int(sum(lengths)*SR),2))

def place(t, x, pan=0):
    i = round(t*SR)
    x=x[:max(0,len(out)-i)]
    out[i:i+len(x)]+=x[:,None]*np.sqrt([1-pan,1+pan])

def pitch(key):
    return 440*2**((key-69)/12)

def chord(start, duration, keys, volume):
    t=np.arange(int(SR*(duration+1.8)))/SR
    env=np.minimum(1,t/1.1)**1.5 * np.minimum(1,(duration+1.8-t)/2.1)**1.5
    for j,k in enumerate(keys):
        for side in (-1,1):
            f=pitch(k)*R.uniform(.997,1.003)
            a=TAU*(t*f+.026*np.sin(t*TAU*R.uniform(4.5,5.1)))+R.random()*TAU
            y=sum(np.sin(a*h + R.random()*TAU)/h**1.45 for h in range(1,7))
            place(start,y*env*volume*(1+.2*np.sin(t*3+j))*.21,side*.64)

def bell(start,k,volume):
    t=np.arange(SR*4)/SR
    phase=t*TAU*pitch(k)
    y=sum(np.sin(phase*h)*np.exp(-t*(1+.65*h))/h**1.5 for h in [1,2.003,3.009,5.01,6.87])
    y*=np.minimum(1,t*250)
    place(start,y*volume,.32)
    place(start+.33,y*volume*.22,-.48)

def drum(start,v):
    t=np.arange(SR*2)/SR
    strike=np.sin(TAU*(54*t-2.4*np.exp(-30*t)))+.4*np.sin(TAU*92*t)
    strike+=sosfilt(butter(2,1200,fs=SR,output='sos'),R.normal(size=len(t)))*np.exp(-45*t)*4
    place(start,strike*v*np.exp(-4*t)*np.minimum(1,t*220))

# D modal theme. Eight bars each. The final movement opens to a major third.
roots=[[38,38,34,36,38,41,36,38],[38,38,36,34,31,33,38,38],
       [34,36,38,41,34,36,33,38],[38,36,34,33,38,36,34,33],
       [34,36,38,38,31,34,36,33],[38,43,35,45,43,45,38,38]]
theme=[[69,74,76,77,76,74,69,62],[62,65,69,67,65,62,57,0],
       [65,67,69,72,74,76,72,69],[62,69,74,76,77,76,74,69],
       [77,76,74,69,67,65,60,57],[69,74,76,78,81,76,74,0]]
start=0
for m,L in enumerate(lengths):
    beat=L/32
    wind=R.normal(size=int(L*SR))
    wind=sosfilt(butter(2,[130,700],fs=SR,btype='bandpass',output='sos'),wind)
    place(start,wind*np.sin(np.linspace(0,np.pi,len(wind)))**2*.017)
    for i,root in enumerate(roots[m]):
        at=start+beat*4*i
        third=3 if root in [31,33,35,38] and m!=5 else 4
        chord(at,beat*4,[root,root+7,root+12,root+12+third],.024 if m!=5 else .031)
        k=theme[m][i]
        if k: bell(at+.08,k,.041)
        if m in [2,3,5] or (m==0 and i>3):
            bell(at+beat*2.5,root+19,.023)
            bell(at+beat*3,root+24,.015)
        if i==0 or (m in [1,2,3,5] and i<6) or i==4:
            drum(at,.086 if i%2==0 else .055)
        if m in [1,3] and 1<=i<=5:
            drum(at+beat*2,.04)
            drum(at+beat*3.5,.028)
    start+=L
for c in [0,1]:
    t=np.arange(SR*3)/SR
    room=R.normal(size=len(t))*np.exp(-2.7*t)
    room[:1050]=0
    out[:,c]+=fftconvolve(out[:,c],room/np.linalg.norm(room))[:len(out)]*.41
out*=.020/np.std(out)
out[-2*SR:]*=np.linspace(1,0,2*SR)[:,None]
sf.write('src/assets/audio/passage.mp3',out,SR,bitrate_mode='VARIABLE',compression_level=.7)
print('score',len(out)/SR,np.max(np.abs(out)))
