/**
 * Web Audio API 史诗氛围配乐 + 本地 edge-tts 纪录片旁白音画同步引擎
 * - 合成克制低沉的大提琴/低音铺底氛围音 (Drone) 与转场低频冲击声 (Sub-bass Hit)
 * - 预留挂载本地 ./assets/bgm.mp3 扩展接口
 * - 精准播放、暂停、切章、静音与自动避让 (Ducking)
 */
export class AudioDirector {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.droneGain = null;
    this.droneOscs = [];
    this.muted = false;
    this.started = false;

    this.voiceAudio = new Audio();
    this.voiceAudio.preload = 'auto';

    this.bgmAudio = null;
    this.onVoiceEnded = null;
    this.voiceAudio.addEventListener('ended', () => {
      if (this.onVoiceEnded) this.onVoiceEnded();
    });
  }

  _ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.85;
    this.masterGain.connect(this.ctx.destination);

    // 合成低沉大提琴/低音提琴氛围铺底 (D2 + A2 + F3 微失谐温暖暗音色)
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.0001;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 280;
    lp.Q.value = 1.2;

    this.droneGain.connect(lp);
    lp.connect(this.masterGain);

    const freqs = [73.42, 73.78, 110.0, 146.83, 174.61]; // D2, D2+, A2, D3, F3
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = idx < 2 ? 0.14 : 0.08;
      osc.connect(g);
      g.connect(this.droneGain);
      osc.start();
      this.droneOscs.push({ osc, baseFreq: f });
    });

    // 柔和呼吸 LFO 调制低通滤波器，营造史诗弦乐绵延质感
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 85;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();
  }

  /** 启动配乐氛围（必须在用户首次点击交互后调用） */
  startSoundscape(optionalBgmUrl = null) {
    this._ensureContext();
    this.started = true;
    if (this.ctx && this.droneGain) {
      this.droneGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.droneGain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 1.4);
    }

    // 预留本地 BGM 接口（若用户放入 ./assets/bgm.mp3 可自动接管）
    if (optionalBgmUrl && !this.bgmAudio) {
      const bgm = new Audio(optionalBgmUrl);
      bgm.loop = true;
      bgm.volume = 0.22;
      bgm.play().then(() => {
        this.bgmAudio = bgm;
        if (this.droneGain && this.ctx) {
          this.droneGain.gain.setTargetAtTime(0.06, this.ctx.currentTime, 0.8);
        }
      }).catch(() => {
        // 无外部 BGM 文件时静默使用 Web Audio 合成氛围音
      });
    }
  }

  /** 切换氛围调性：'somber'（史诗小调） | 'triumph'（会宁会师温暖大调） */
  setMood(mood = 'somber') {
    if (!this.ctx || this.droneOscs.length < 5) return;
    const now = this.ctx.currentTime;
    // 将第 5 声部从 F3 (174.61Hz, D小调) 平滑推升至 F#3 (185.00Hz, D大调光辉和弦)
    const targetF = mood === 'triumph' ? 185.0 : 174.61;
    this.droneOscs[4].osc.frequency.setTargetAtTime(targetF, now, 1.6);
  }

  /** 章节转场 / 敌我数字冲击：低频电影重击 (Sub-Bass Cinema Hit) */
  playSubHit() {
    if (this.muted) return;
    this._ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(76, now);
    osc.frequency.exponentialRampToValueAtTime(27, now + 0.95);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.45);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.5);
  }

  /** 播放指定章节旁白 MP3 */
  playVoice(audioUrl) {
    this._ensureContext();
    this.voiceAudio.pause();
    this.voiceAudio.src = audioUrl;
    this.voiceAudio.currentTime = 0;
    this.voiceAudio.muted = this.muted;
    this.voiceAudio.volume = 0.96;
    if (this.ctx && this.droneGain) {
      this.droneGain.gain.setTargetAtTime(0.18, this.ctx.currentTime, 0.5);
    }
    return this.voiceAudio.play().catch(() => {});
  }

  pauseAll() {
    this.voiceAudio.pause();
    if (this.bgmAudio) this.bgmAudio.pause();
    if (this.ctx && this.droneGain) {
      this.droneGain.gain.setTargetAtTime(0.04, this.ctx.currentTime, 0.4);
    }
  }

  resumeAll() {
    this._ensureContext();
    if (this.voiceAudio.src && !this.voiceAudio.ended) {
      this.voiceAudio.play().catch(() => {});
    }
    if (this.bgmAudio && !this.muted) this.bgmAudio.play().catch(() => {});
    if (this.ctx && this.droneGain) {
      this.droneGain.gain.setTargetAtTime(0.18, this.ctx.currentTime, 0.5);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    this.voiceAudio.muted = this.muted;
    if (this.bgmAudio) this.bgmAudio.muted = this.muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.12);
    }
    return this.muted;
  }

  getCurrentVoiceTime() {
    return this.voiceAudio.currentTime || 0;
  }
}
