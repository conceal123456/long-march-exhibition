// Time codes follow exactSubtitles.json. Render every cue from absolute time so a
// jump in the middle of a shot produces the same frame as uninterrupted playback.
const cues = [
  [[5.4,8.8,'出发时的中央红军','86,000','余人'], [14.6,18.7,'长征行程','25,000','里']],
  [[7.55,10.56,'湘江两岸　·　兵力对比','1 : 3.5',''],[15.9,24.7,'中央红军人数变化','loss','']],
  [[6,13.6,'赤水河谷','crossings',''],[16.8,21.9,'1935.05　·　皎平渡','巧渡金沙江','']],
  [[5.35,9.95,'一昼夜急行','240','里'],[10.7,13.72,'大渡河上','13','根铁索'],[15.15,20.6,'红四团','22','名突击勇士']],
  [[3.05,6.68,'夹金山垭口　·　海拔','4,114','米'],[6.78,10.48,'松潘草地　·　海拔约','3,500','米'],[16.8,21.4,'他们的平均年龄','不到二十岁','']],
  [[7,12.5,'从出发到会师','744','个昼夜'],[16.9,25.6,'1934　—　1936','finale','']]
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
    const cue=cues[seg].find(([start,end])=>t>=start&&t<=end);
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
      this.label.style.opacity=unit(Math.min(t-cue[0],cue[1]-t)*2.55);
      this.label.style.translate='0 '+(18*(1-unit((t-cue[0])/.8))**3)+'px';
      if(cue[3]==='loss'){
        const remain=86-Math.round(56*unit((t-16.1)/4.54));
        if(this.remain!==remain) {
          for(let i=0;i<86;i++) this.grid.children[i].classList.toggle('lost',i>=remain);
          this.remain=remain;
        }
      } else if(cue[3]==='crossings'){
        const n=Math.floor(unit((t-6)/7.6)*4);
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
