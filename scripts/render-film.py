"""Run npm run dev before exporting. Requires Chrome, playwright, imageio-ffmpeg."""
from pathlib import Path
import subprocess, tempfile, sys
female = "--female" in sys.argv
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

root=Path(__file__).resolve().parents[1]
audio=root/'src/assets/audio'
voice = audio/'female' if female else audio
output = '铁血长征_宣传片_女声.mp4' if female else '铁血长征_宣传片_1080p.mp4'
with tempfile.TemporaryDirectory(dir=root/'node_modules') as temp:
    raw=Path(temp)/'film.h264'
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--mute-audio'])
        page=browser.new_page(viewport={'width':1920,'height':1080})
        page.on('console',lambda m:print(m.text[:280],flush=True))
        page.on('pageerror',lambda e:print(e,flush=True))
        # Avoid a Vite hot reload midway through a long render.
        page.route_web_socket('**/*', lambda ws: None)
        page.goto('http://127.0.0.1:5173/')
        with page.expect_download(timeout=900000) as dl:
            starts=page.evaluate("async female=> (await import('/scripts/render-film.js')).render(female)",female)
        dl.value.save_as(raw)
        browser.close()
    cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','warning','-y','-r','30','-i',str(raw),'-i',str(audio/'passage.mp3')]
    filters=['[1:a]asplit=2[s][intro]','[s]adelay=3600:all=1,volume=0.8[score]',
             '[intro]atrim=0:3.6,afade=t=in:d=0.25,afade=t=out:st=2.4:d=1.2[lead]']
    tracks='[score][lead]'
    for i,at in enumerate(starts):
        cmd+=['-i',str(voice/f'ch{i+1:02d}.mp3')]
        filters.append(f'[{i+2}:a]adelay={round(1000*at)}:all=1[v{i}]')
        tracks+=f'[v{i}]'
    filters.append(tracks+'amix=inputs=8:normalize=0,volume=1.35,alimiter=limit=0.96:level=false[mix]')
    cmd+=['-filter_complex',';'.join(filters),'-map','0:v','-map','[mix]','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',str(root/'dist'/output)]
    subprocess.run(cmd,check=True)
