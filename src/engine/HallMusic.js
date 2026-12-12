// A quiet pentatonic score. Schedule one phrase ahead so tab switches
// and pauses preserve the rhythm without loading an external recording.
const melody = [
  62, 69, 74, 76, 78, 76, 74, null, 71, 69, 66, 62, 64, null, 69, null,
  71, 74, 81, 78, 76, 74, 69, null, 66, 69, 64, 66, 62, null, null, null,
];
export class HallMusic {
  enabled = false;

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.next = this.ctx.currentTime;
        this.beat = 0;
      }
      this.resume();
    } else this.pause();
  }

  resume() {
    if (!this.enabled || this.timer) return;
    this.ctx.resume();
    this.schedule();
    this.timer = window.setInterval(()=>this.schedule(),500);
  }

  pause() {
    clearInterval(this.timer);
    this.timer = null;
    this.ctx?.suspend();
  }

  schedule() {
    const now = this.ctx.currentTime;
    this.next = Math.max(now,this.next);
    while(this.next < now+3) {
      const pitch = melody[this.beat];
      if (pitch) {
        this.note(pitch,this.next,.055,3.8);
        this.note(pitch+12,this.next+.005,.012,1.3);
        this.note(pitch,this.next+.42,.012,3);
      }
      if (this.beat%4===0) this.note([38,45,43,45,47,42,43,38][this.beat/4],this.next,.045,6);
      this.beat=(this.beat+1)%melody.length;
      this.next+=.82;
    }
  }

  note(pitch,t,volume,duration) {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.frequency.value = 440 * 2**((pitch-69)/12);
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(volume,t+(pitch<50?.65:.04));
    amp.gain.exponentialRampToValueAtTime(.00001,t+duration);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t+duration);
  }
}
