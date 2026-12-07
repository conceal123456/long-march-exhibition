/**
 * 红军长征交互式数字展馆 — Canvas 分站点动态大气与天气粒子引擎
 * 支持：湘江硝烟火星、夹金山高寒暴雪、松潘草地冷灰浓雾、会宁暖金浮尘等九种独立氛围
 */
(function () {
  'use strict';

  class AtmosphereEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.currentMode = 'dawn_embers';
      this.particles = [];
      this.fogBanks = [];
      this.alpha = 1;
      this.targetAlpha = 1;
      this.pendingMode = null;
      this.time = 0;
      this.rafId = null;

      this.resize();
      window.addEventListener('resize', () => this.resize());
      this._initMode(this.currentMode);
      this._start();
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    setMode(mode) {
      if (mode === this.currentMode && !this.pendingMode) return;
      this.pendingMode = mode;
      this.targetAlpha = 0;
    }

    _initMode(mode) {
      this.currentMode = mode;
      this.particles = [];
      this.fogBanks = [];

      const W = this.width;
      const H = this.height;
      const rand = (min, max) => min + Math.random() * (max - min);

      if (mode === 'xiangjiang_sparks') {
        // 血战湘江：暗红火星 + 缓慢飘升的硝烟微粒
        for (let i = 0; i < 68; i++) {
          const isSmoke = i < 16;
          this.particles.push({
            kind: isSmoke ? 'smoke' : 'ember',
            x: rand(0, W),
            y: rand(0, H),
            vx: rand(0.25, 0.95),
            vy: isSmoke ? rand(-0.45, -0.18) : rand(-1.35, -0.4),
            size: isSmoke ? rand(48, 120) : rand(1.1, 3.0),
            opacity: isSmoke ? rand(0.03, 0.075) : rand(0.35, 0.9),
            phase: rand(0, Math.PI * 2),
            flicker: rand(0.03, 0.08),
            hue: Math.random() > 0.3 ? 'crimson' : 'amber'
          });
        }
      } else if (mode === 'jiajin_snow') {
        // 翻越夹金山：多景深斜向风雪粒子
        for (let i = 0; i < 165; i++) {
          const depth = rand(0.35, 1.0);
          this.particles.push({
            kind: 'snow',
            x: rand(-60, W + 60),
            y: rand(-40, H + 20),
            vx: rand(-2.4, -0.9) * depth,
            vy: rand(1.1, 2.8) * depth,
            size: rand(1.0, 3.4) * depth,
            opacity: rand(0.24, 0.82) * depth,
            phase: rand(0, Math.PI * 2),
            sway: rand(0.35, 1.1)
          });
        }
      } else if (mode === 'songpan_fog') {
        // 过松潘草地：多层冷灰薄雾缓动 + 湿冷细粒
        for (let i = 0; i < 14; i++) {
          this.fogBanks.push({
            x: rand(-200, W + 200),
            y: rand(H * 0.12, H * 0.92),
            rx: rand(220, 440),
            ry: rand(70, 145),
            vx: rand(0.18, 0.48) * (Math.random() > 0.25 ? 1 : -1),
            opacity: rand(0.045, 0.115),
            phase: rand(0, Math.PI * 2)
          });
        }
        for (let i = 0; i < 55; i++) {
          this.particles.push({
            kind: 'mist_drop',
            x: rand(0, W),
            y: rand(0, H),
            vx: rand(0.25, 0.65),
            vy: rand(0.2, 0.55),
            size: rand(0.9, 2.0),
            opacity: rand(0.12, 0.32),
            phase: rand(0, Math.PI * 2)
          });
        }
      } else if (mode === 'huining_gold') {
        // 会宁三军会师：暖金色微光浮尘缓慢升腾
        for (let i = 0; i < 72; i++) {
          this.particles.push({
            kind: 'gold_mote',
            x: rand(0, W),
            y: rand(0, H),
            vx: rand(-0.22, 0.28),
            vy: rand(-0.52, -0.14),
            size: rand(1.1, 3.1),
            opacity: rand(0.22, 0.78),
            phase: rand(0, Math.PI * 2),
            twinkle: rand(0.02, 0.055)
          });
        }
      } else if (mode === 'luding_sparks') {
        // 飞夺泸定桥：峡谷疾风与铁索火花
        for (let i = 0; i < 58; i++) {
          this.particles.push({
            kind: i < 42 ? 'ember' : 'wind_streak',
            x: rand(0, W),
            y: rand(0, H),
            vx: rand(1.2, 3.2),
            vy: rand(-0.8, 0.2),
            size: i < 42 ? rand(1.0, 2.5) : rand(26, 58),
            opacity: i < 42 ? rand(0.32, 0.85) : rand(0.06, 0.14),
            phase: rand(0, Math.PI * 2),
            flicker: rand(0.04, 0.1),
            hue: Math.random() > 0.45 ? 'amber' : 'crimson'
          });
        }
      } else if (mode === 'chishui_mist') {
        // 四渡赤水：河谷轻雾 + 微光浮尘
        for (let i = 0; i < 8; i++) {
          this.fogBanks.push({
            x: rand(-150, W + 150),
            y: rand(H * 0.2, H * 0.82),
            rx: rand(180, 320),
            ry: rand(60, 110),
            vx: rand(0.15, 0.35),
            opacity: rand(0.03, 0.065),
            phase: rand(0, Math.PI * 2)
          });
        }
        for (let i = 0; i < 36; i++) {
          this.particles.push({
            kind: 'dust',
            x: rand(0, W),
            y: rand(0, H),
            vx: rand(-0.18, 0.32),
            vy: rand(-0.22, 0.18),
            size: rand(1.0, 2.1),
            opacity: rand(0.14, 0.42),
            phase: rand(0, Math.PI * 2)
          });
        }
      } else if (mode === 'jinsha_torch') {
        // 巧渡金沙江：夜渡松明火把微光
        for (let i = 0; i < 48; i++) {
          this.particles.push({
            kind: 'ember',
            x: rand(0, W),
            y: rand(0, H),
            vx: rand(-0.25, 0.45),
            vy: rand(-0.75, -0.22),
            size: rand(1.0, 2.4),
            opacity: rand(0.26, 0.72),
            phase: rand(0, Math.PI * 2),
            flicker: rand(0.03, 0.07),
            hue: 'amber'
          });
        }
      } else {
        // 瑞金出发 / 遵义会议：沉静档案暖尘微粒
        const warm = mode === 'zunyi_lamplight';
        for (let i = 0; i < 42; i++) {
          this.particles.push({
            kind: warm ? 'gold_mote' : 'dust',
            x: rand(0, W),
            y: rand(0, H),
            vx: rand(-0.15, 0.22),
            vy: rand(-0.26, -0.05),
            size: rand(1.0, 2.3),
            opacity: rand(0.14, warm ? 0.52 : 0.34),
            phase: rand(0, Math.PI * 2),
            twinkle: rand(0.015, 0.04)
          });
        }
      }
    }

    _start() {
      const tick = () => {
        this._updateAndDraw();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    _updateAndDraw() {
      const ctx = this.ctx;
      const W = this.width;
      const H = this.height;
      this.time += 0.016;

      // 平滑切换透明度过渡
      if (this.pendingMode) {
        this.alpha += (0 - this.alpha) * 0.12;
        if (this.alpha < 0.03) {
          this._initMode(this.pendingMode);
          this.pendingMode = null;
          this.targetAlpha = 1;
        }
      } else {
        this.alpha += (this.targetAlpha - this.alpha) * 0.06;
      }

      ctx.clearRect(0, 0, W, H);
      if (this.alpha <= 0.01) return;

      ctx.save();
      ctx.globalAlpha = this.alpha;

      // 1. 绘制冷雾层（松潘草地 / 赤水河谷）
      for (const f of this.fogBanks) {
        f.x += f.vx;
        if (f.x - f.rx > W + 80) f.x = -f.rx - 40;
        if (f.x + f.rx < -80) f.x = W + f.rx + 40;

        const breath = 0.85 + 0.15 * Math.sin(this.time * 0.5 + f.phase);
        const grad = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, f.rx);
        const col = this.currentMode === 'songpan_fog' ? '156, 170, 176' : '188, 178, 156';
        grad.addColorStop(0, `rgba(${col}, ${(f.opacity * breath).toFixed(4)})`);
        grad.addColorStop(0.55, `rgba(${col}, ${(f.opacity * 0.42 * breath).toFixed(4)})`);
        grad.addColorStop(1, `rgba(${col}, 0)`);

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(1, f.ry / f.rx);
        ctx.beginPath();
        ctx.arc(0, 0, f.rx, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      }

      // 2. 绘制粒子
      for (const p of this.particles) {
        p.phase += 0.025;

        if (p.kind === 'snow') {
          const gust = Math.sin(this.time * 0.7) * 0.65;
          p.x += p.vx + gust + Math.sin(p.phase) * p.sway * 0.35;
          p.y += p.vy;
          if (p.y > H + 12) { p.y = -12; p.x = Math.random() * (W + 120); }
          if (p.x < -30) p.x = W + 20;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(232, 240, 248, ${p.opacity.toFixed(3)})`;
          ctx.fill();
        } else if (p.kind === 'ember') {
          p.x += p.vx + Math.sin(p.phase * 1.4) * 0.35;
          p.y += p.vy;
          if (p.y < -16) { p.y = H + 16; p.x = Math.random() * W; }
          if (p.x > W + 20) p.x = -20;
          if (p.x < -20) p.x = W + 20;

          const pulse = 0.55 + 0.45 * Math.sin(this.time * 5 + p.phase * 4);
          const a = p.opacity * pulse;
          const rgb = p.hue === 'crimson' ? '217, 68, 60' : '226, 152, 74';
          const grad = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, p.size * 3.2);
          grad.addColorStop(0, `rgba(255, 226, 184, ${Math.min(1, a * 1.15).toFixed(3)})`);
          grad.addColorStop(0.35, `rgba(${rgb}, ${a.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 3.2, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        } else if (p.kind === 'smoke') {
          p.x += p.vx * 0.45;
          p.y += p.vy;
          if (p.y < -p.size) { p.y = H + p.size; p.x = Math.random() * W; }
          if (p.x > W + p.size) p.x = -p.size;

          const grad = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, p.size);
          grad.addColorStop(0, `rgba(110, 44, 42, ${p.opacity.toFixed(3)})`);
          grad.addColorStop(1, 'rgba(60, 32, 32, 0)');
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        } else if (p.kind === 'wind_streak') {
          p.x += p.vx * 2.2;
          p.y += p.vy;
          if (p.x > W + 80) { p.x = -80; p.y = Math.random() * H; }
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.size, p.y - 3);
          ctx.strokeStyle = `rgba(210, 196, 174, ${p.opacity.toFixed(3)})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        } else if (p.kind === 'gold_mote') {
          p.x += p.vx + Math.sin(p.phase) * 0.16;
          p.y += p.vy;
          if (p.y < -15) { p.y = H + 15; p.x = Math.random() * W; }
          if (p.x < -15) p.x = W + 15;
          if (p.x > W + 15) p.x = -15;

          const tw = 0.45 + 0.55 * Math.sin(this.time * 2.6 + p.phase * 3);
          const a = p.opacity * tw;
          const grad = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, p.size * 3.4);
          grad.addColorStop(0, `rgba(255, 240, 198, ${a.toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(200, 169, 106, ${(a * 0.72).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(200, 169, 106, 0)');

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 3.4, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        } else if (p.kind === 'mist_drop' || p.kind === 'dust') {
          p.x += p.vx + Math.sin(p.phase) * 0.15;
          p.y += p.vy;
          if (p.y > H + 10) p.y = -10;
          if (p.y < -10) p.y = H + 10;
          if (p.x > W + 10) p.x = -10;
          if (p.x < -10) p.x = W + 10;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          const col = p.kind === 'mist_drop' ? '176, 192, 198' : '200, 180, 140';
          ctx.fillStyle = `rgba(${col}, ${p.opacity.toFixed(3)})`;
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  window.AtmosphereEngine = AtmosphereEngine;
})();
