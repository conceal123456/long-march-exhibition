// Vite-only, frame-accurate video export. The live application does not load this module.
import {storyboardFor} from '../src/data/storyboard.js';
import {FilmGraphics} from '../src/engine/FilmGraphics.js';
import {CinemaStage} from '../src/engine/CinemaStage.js';
import lettering from '../src/assets/ink/title.webp';

const clamp = x=>Math.min(1,Math.max(0,x));
const W=1920,H=1080,fps=30;
function surface(){
  const c=document.createElement('canvas');
  c.width=W;c.height=H;
  return c.getContext('2d',{alpha:false});
}
const preload=async url=>{const img=new Image();img.src=url;await img.decode();return img};
export async function render(female=false) {
  const STORYBOARD=storyboardFor(female);
  const shots=STORYBOARD.flatMap(ch=>ch.segments);
  for(const shot of shots) if(shot.imgA) shot.image=await preload(shot.imgA);
  const brush=await preload(lettering);
  const plate=surface(),prev=surface(),frame=surface();
  const graphics=new FilmGraphics(document.createElement('div'));
  const target=document.createElement('div');
  target.style='width:1920px;height:1080px';
  document.body.appendChild(target);
  class ExportStage extends CinemaStage { _startLoop(){} }
  const stage=new ExportStage(target,document.createElement('div'));
  stage.setSandboxOptions({autoOrbit:false,showCallouts:false,layers:{tactics:false,borders:false}});
  stage.scene.fog.density=.006;
  stage.renderer.setSize(W,H);
  const chunks=[];
  let error=null;
  const encoder=new VideoEncoder({output:chunk=>{
    const buf=new Uint8Array(chunk.byteLength);chunk.copyTo(buf);chunks.push(buf);
  },error:e=>{error=e}});
  const config={codec:'avc1.640028',avc:{format:'annexb'},width:W,height:H,framerate:fps,bitrate:11000000,latencyMode:'realtime'};
  if(!(await VideoEncoder.isConfigSupported(config)).supported) throw Error('No AVC encoder');
  encoder.configure(config);
  const totals=STORYBOARD.map(ch=>ch.duration);
  const intro=3.6;
  const starts=totals.map((_,i)=>intro+totals.slice(0,i).reduce((a,b)=>a+b,0));
  const end=intro+totals.reduce((a,b)=>a+b,0);
  const vignette=frame.createLinearGradient(0,0,0,H);
  for(const [n,c] of [[0,'#06091088'],[.32,'#0000'],[.57,'#0000'],[.91,'#010308c9'],[1,'#010308']])vignette.addColorStop(n,c);
  const side=frame.createLinearGradient(0,0,W*.61,0);
  side.addColorStop(0,'#080a13bc');side.addColorStop(1,'#05080f00');
  const titleFont='KaiTi, STKaiti, SimSun';
  const gold='#ffdea2',ivory='#fff5de';
  function text(str,x,y,size,font='SimSun',color=ivory,align='left',spacing=2) {
    frame.save();
    frame.fillStyle=color;frame.font='bold '+size+'px '+font;
    frame.letterSpacing=spacing+'px';frame.textAlign=align;
    frame.shadowColor='#080a0f';frame.shadowBlur=13;frame.shadowOffsetY=3;
    frame.fillText(str,x,y);
    frame.restore();
  }
  let lastShot;
  for(let i=0;i<Math.ceil(end*fps);i++){
    const now=i/fps;
    const n=Math.max(0,starts.findLastIndex(v=>v<=now));
    const t=now-starts[n],ch=STORYBOARD[n];
    const ix=Math.max(0,ch.segments.findLastIndex(seg=>seg.t0<=t));
    const shot=ch.segments[ix];
    const u=clamp((t-shot.t0)/( (ch.segments[ix+1]?.t0??ch.duration)-shot.t0 ));
    if(shot!==lastShot) {
      prev.drawImage(plate.canvas,0,0);
      lastShot=shot;
    }
    graphics.frame(ch,ix,t,n,stage,true);
    if(shot.flight) {
      stage.sandtable.update(now);
      stage.sandtable.standard.rotation.y=stage.controls.getAzimuthalAngle();
      stage.renderer.render(stage.scene,stage.camera);
      plate.drawImage(stage.renderer.domElement,0,0);
    } else {
      const img=shot.image;
      const scale=1.03+.078*((n+ix)%2?1-u:u)+(t<0?(-t)*.016:0);
      const width=Math.max(W,H*img.width/img.height)*scale;
      const height=width*img.height/img.width;
      plate.drawImage(img,(W-width)*.5,(H-height)*.5,width,height);
    }
    frame.drawImage(plate.canvas,0,0);
    if(ix>0&&t-shot.t0<.66){
      frame.globalAlpha=1-clamp((t-shot.t0)/.66);
      frame.drawImage(prev.canvas,0,0);frame.globalAlpha=1;
    }
    frame.fillStyle=vignette;frame.fillRect(0,0,W,H);
    frame.fillStyle=side;frame.fillRect(0,0,W,H);
    frame.drawImage(graphics.g.canvas,0,0,W,H);
    if(t<0){
      frame.globalAlpha=clamp(Math.min(now*1.4,-t*1.6));
      frame.save();
      frame.globalCompositeOperation='screen';frame.filter='invert(1) sepia(.35)';
      frame.beginPath();frame.rect(90,335,now*690,292);frame.clip();frame.drawImage(brush,96,343,826,276);
      frame.restore();
      text('1934   —   1936',152,312,31,'Arial',gold,'left',5);
      text('红 军 长 征　·　数 字 纪 录 片',148,700,31,'SimSun',gold);
    } else {
      if(t<ch.titleShow[1]){
        const k=clamp(t*1.7);
        frame.globalAlpha=Math.min(k,clamp((ch.titleShow[1]-t)*2.5));
        text('第'+ch.cnNum+'幕    ───    '+ch.dateCn,135,387,30,'Arial, SimSun',gold,'left',3);
        text(ch.title.split(' · ')[0],130-(1-k)**2*40,578,137,titleFont,ivory,'left',9);
        frame.fillStyle='#c33a20';frame.fillRect(140,638,190*k,6);
      }
      const cue=graphics.cue;
      if(cue){
        const loss=cue[3]==='loss', finale=cue[3]==='finale';
        const y=loss?302:finale?348:428;
        frame.globalAlpha=Number(graphics.label.style.opacity);
        text(cue[2],138,y,31,'Arial, SimSun',gold,'left',4);
        if(finale){
          text('每一代人',130,y+144,90,titleFont);
          text('有每一代人的长征路',130,y+268,90,titleFont);
        }else{
          // Lining figures and smaller units share one baseline, including both loss figures.
          let x=132;
          const runs=loss ? [...graphics.value.childNodes] : [graphics.value,graphics.label.querySelector('em')];
          for(const run of runs){
            const str=run.textContent;
            if(!str) continue;
            const arrow=run.nodeName==='B';
            const size=arrow?60:run.nodeName==='SPAN'||run.nodeName==='EM'?42:loss?94:110;
            const font='Arial, KaiTi, SimSun';
            text(str,x,y+147,size,font,arrow?gold:ivory,'left',1);
            frame.font='bold '+size+'px '+font;
            frame.letterSpacing='1px';
            x+=frame.measureText(str).width+14;
          }
          if(loss){
            for(let j=0;j<86;j++){
              const x=138+j%15*38,top=y+210+Math.floor(j/15)*37;
              frame.fillStyle=graphics.grid.children[j].classList.contains('lost')?'#161819a6':'#c93822';
              frame.strokeStyle='#fdf3db88';frame.fillRect(x,top,28,28);frame.strokeRect(x,top,28,28);
            }
            text('每格约一千人　·　人数变化示意',138,y+466,24);
          }
        }
      }
      const line=ch.subtitles.find(c=>t>=c.t0&&t<=c.t1);
      frame.globalAlpha=1;
      if(line)text(line.text,W/2,938,44,'SimSun',ivory,'center',3);
    }
    frame.globalAlpha=1;frame.fillStyle='#050608';
    frame.fillRect(0,0,W,70);frame.fillRect(0,H-70,W,70);
    frame.globalAlpha=clamp(Math.max(1-now*1.55,(t-ch.duration+1.18)/1.18,n>0?1-t*2.5:0));
    frame.fillRect(0,0,W,H);frame.globalAlpha=1;
    const vf=new VideoFrame(frame.canvas,{timestamp:Math.round(i*1e6/fps)});
    encoder.encode(vf,{keyFrame:i%60===0});vf.close();
    if(i%300===0) console.log('Rendering '+Math.round(now)+' s');
    while(encoder.encodeQueueSize>6&&!error)await new Promise(r=>setTimeout(r,4));
    if(error) throw error;
  }
  await encoder.flush();
  encoder.close();
  const a=document.createElement('a');
  a.download='film.h264';a.href=URL.createObjectURL(new Blob(chunks));
  a.click();
  return starts;
}
