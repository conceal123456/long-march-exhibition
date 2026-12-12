// Time codes follow exactSubtitles.json. Render every cue from absolute time so a
// jump in the middle of a shot produces the same frame as uninterrupted playback.
// Start/end refer to subtitle indices. An omitted end runs through the last phrase.
const marks = [
  [[4,6,'出发时的中央红军','86,000','余人']],
  [[4,null,'从出发到渡过湘江','loss','']],
  [[3,6,'赤水河谷','crossings',''],[6,null,'1935.05　·　皎平渡','巧渡金沙江','']],
  [[3,4,'大渡河上','13','根铁索'],[4,5,'红四团','22','名突击队员']],
  [[4,6,'1935.08　·　川西北','松潘草地','']],
  [[2,3,'1936.10　·　三大主力会师','会宁 · 将台堡',''],[7,null,'1934　—　1936','finale','']]
];
const unit = n => Math.min(1,Math.max(0,n));
const fract = x => x-Math.floor(x);
export class FilmGraphics {
  constructor(root) {
    this.root = root;
    this.layer=document.createElement('div');
    this.layer.className='film-graphics';
    this.layer.innerHTML='<canvas width="1440" height="810"></canvas><aside><small></small><div><strong></strong><em></em></div><section></section></aside><div class="film-fade"></div>';
    root.appendChild(this.layer);
    this.g=this.layer.querySelector('canvas').getContext('2d');
    this.label=this.layer.querySelector('aside');
    this.label.hidden=true;
    this.value=this.label.querySelector('strong');
    this.grid=this.label.querySelector('section');
    this.fade=this.layer.querySelector('.film-fade');
    this.grid.innerHTML='<i></i>'.repeat(86)+'<span>每格约一千人　·　人数变化示意</span>';
    this.seeds=Array.from({length:350},(_,i)=>[fract(i*.53819),fract(i*.75171),fract(i*.42777)]);
  }

  frame(ch,index,t,seg,stage,playing) {
    const shot = ch.segments[index];
    const u=unit((t-shot.t0)/((ch.segments[index+1]?.t0??ch.duration)-shot.t0));
    const dirty=this.lastShot!==shot;
    if(!dirty && this.lastTime===t) return;
    this.lastShot=shot;
    this.lastTime=t;
    if(shot.flight) {
      const [a,b,r0,r1,d,h]=shot.flight;
      stage.followRoute(a+(b-a)*u,r0+(r1-r0)*u,d*(1.1-.2*u),h*(1.13-.22*u),true);
    }
    if (this.chapter!==ch) {
      this.chapter=ch;
      this.marks=marks[seg].map(([a,b,...details])=>
        [ch.subtitles[a].t0,details[1]==='finale' ? ch.duration : b==null ? ch.voiceDuration : ch.subtitles[b].t0,...details]);
    }
    const cue=this.marks.find(([start,end])=>t>=start&&t<=end);
    if(cue!==this.cue) {
      this.cue=cue;
      this.label.hidden=!cue;
      if(cue) {
        this.label.querySelector('small').textContent=cue[2];
        this.label.className=cue[3]==='finale'?'last-word':cue[3]==='loss'?'loss':'';
        if(cue[3]==='loss') {
          this.value.innerHTML='8.6<span>万余人</span><b>→</b>3<span>万余人</span>';
          this.remain=null;
        } else this.value.textContent=cue[3]==='finale'?'每一代人\n有每一代人的长征路':cue[3];
        this.label.querySelector('em').textContent=cue[4];
      }
    }
    if(cue) {
      this.label.style.opacity=unit(Math.min(t-cue[0],cue[1]-t)*(cue[3]==='finale'?1.25:2.55));
      this.label.style.translate='0 '+(18*(1-unit((t-cue[0])/.8))**3)+'px';
      if(cue[3]==='loss'){
        const remain=86-Math.round(56*unit((t-cue[0])/(.76*(cue[1]-cue[0]))));
        if(this.remain!==remain) {
          for(let i=0;i<86;i++) this.grid.children[i].classList.toggle('lost',i>=remain);
          this.remain=remain;
        }
      } else if(cue[3]==='crossings'){
        const n=Math.floor(unit((t-cue[0])/(cue[1]-cue[0]))*4);
        this.value.textContent=['一渡赤水','二渡赤水','三渡赤水','四渡赤水'][Math.min(3,n)];
      }
    }
    this.fade.style.opacity=unit(Math.max(1-t/.47,1-(ch.duration-t)/1.05));
    this.drawAir(shot.weather,t);
  }

  drawAir(kind,t) {
    const g=this.g;
    g.clearRect(0,0,1440,810);
    if(!kind) return;
    const rain=kind==='rain', snow=kind==='snow';
    g.fillStyle=snow?'#f3faff':kind==='fire'?'#ff8932':'#ffce6b';
    g.strokeStyle='#e6f7ff';
    g.globalCompositeOperation='lighter';
    for(const [a,b,c] of this.seeds) {
      const rate=.5+1.2*c;
      const y=fract(b+t*rate*(rain?.77:snow?.099:-.054));
      const x=fract(a+(rain?-y*.12:Math.sin(t*rate+a*40)*.02+t*.022*rate))*1440;
      g.globalAlpha=(rain?.21:snow?.74:.6)*(.59+.4*Math.sin(3*t+b*81))*Math.sin(y*Math.PI);
      const r=.6+c*c*(snow?3:1.35);
      if(rain) {
        g.beginPath();g.moveTo(x,y*810);g.lineTo(x-4*rate,y*810+20*rate);g.stroke();
      } else {
        g.beginPath();g.arc(x,y*810,r,0,6.29);g.fill();
        g.globalAlpha*=.14;g.beginPath();g.arc(x,y*810,r*2.8,0,6.29);g.fill();
      }
    }
  }
}
