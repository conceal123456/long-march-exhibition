// A quiet synthesized soundscape. Left and right track the listener's heading.
export class ValleySound {
  start() {
    if (!this.ctx) {
      const c = this.ctx = new AudioContext();
      this.master = c.createGain();
      this.master.gain.value = 0;
      this.master.connect(c.destination);
      this.layers = [0,1,2].map(i=>{
        const source=c.createBufferSource();
        const buffer=c.createBuffer(1,c.sampleRate*(7+i),c.sampleRate);
        const data=buffer.getChannelData(0);
        // Sparse little clusters of transients for the fire, continuous wind for the other layers.
        let spark=0;
        for(let j=0;j<data.length;j++) {
          if(Math.random()<12/c.sampleRate) spark=Math.random();
          data[j]=(2*Math.random()-1)*(i===2?spark:1);
          spark*=.985;
        }
        const filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner();
        filter.type=i===0?'lowpass':'bandpass';
        filter.Q.value=i===1?1.6:.66;
        gain.gain.value=0;
        source.buffer=buffer;
        source.loop=true;
        source.connect(filter).connect(gain).connect(pan).connect(this.master);
        source.start();
        return {filter,gain,pan};
      });
    }
    clearTimeout(this.timer);
    this.ctx.resume();
    this.master.gain.setTargetAtTime(.48,this.ctx.currentTime,.32);
    this.playing=true;
  }
  stop() {
    this.playing=false;
    if(!this.ctx)return;
    this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.055);
    this.timer=setTimeout(()=>this.ctx.suspend(),350);
  }
  update(index,yaw) {
    if(!this.playing)return;
    const t=this.ctx.currentTime;
    if(t-this.tick<.06)return;
    this.tick=t;
    const gust=1+.24*Math.sin(t*1.4)+.16*Math.sin(t*2.61);
    const profile=[
      [[330,.45,38],[1050,.135,42],[2100,.2,4]],
      [[190,.35,-36],[480,.14,65],[0,0,0]],
      [[145,.26,28],[730,.048,-58],[2300,.52,-36]],
      [[230,.15,-45],[850,.032,41],[0,0,0]]
    ][index];
    this.layers.forEach(({filter,gain,pan},i)=>{
      const [freq,level,angle]=profile[i];
      const direction=(angle-yaw)*Math.PI/180;
      filter.frequency.setTargetAtTime(Math.max(30,freq*(i===1?gust:1)),t,.24);
      gain.gain.setTargetAtTime(level*gust*(.72+.28*Math.cos(direction)),t,.18);
      pan.pan.setTargetAtTime(.75*Math.sin(direction),t,.08);
    });
  }
}
