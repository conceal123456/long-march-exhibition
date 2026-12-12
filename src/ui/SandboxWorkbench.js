import { STATIONS } from '../data/longMarchData.js';

/** 9 站映射到对应 3D 战术预设与可直达的 360° VR 全景编号 */
const STATION_PRESET = ['yudu', 'xiangjiang', 'chishui', 'chishui', 'overview', 'luding', 'jiajin', 'jiajin', 'huining'];
const STATION_TO_VR_IDX = { 5: 0, 6: 1, 7: 2, 8: 3 }; // 泸定桥->0, 夹金山->1, 草地->2, 会宁->3

/**
 * 3D 真实高程战史交互推演工作台（对标 3D 参数化仿真工作台）
 * - 左侧控制栏：744 昼夜行军时间轴滑块、自动推演开关、5 大战术图层开关、地形立体倍率滑块、9 站快速飞镜目录
 * - 右侧考据态势卡：实时兵力/海拔/里程/敌我装备对比、战地日记，以及 4 大地标一键进入 360° VR 实景
 */
export class SandboxWorkbench {
  constructor(rootEl, { getStage, onBackToExhibition, onLaunchCinema, onOpenVr, onOpenQuiz }) {
    this.root = rootEl;
    this.getStage = getStage;
    this.onBackToExhibition = onBackToExhibition;
    this.onLaunchCinema = onLaunchCinema;
    this.onOpenVr = onOpenVr;
    this.onOpenQuiz = onOpenQuiz;

    this.active = false;
    this.progress = 1.0; // 0..1 (对应 Day 0..744)
    this.stationIdx = 8;
    this.autoPlaying = false;
    this.playRaf = 0;
    this.lastPlayTs = 0;
    this.elevationScale = 1.0;
    this.autoOrbit = true;
    this.layers = {
      routes: true,
      tactics: false,
      rivers: true,
      borders: false,
      markers: true,
      callouts: true,
    };

    this._render();
    this._bindEvents();
  }

  _render() {
    const stationsHtml = STATIONS.map(
      (st, idx) => `
        <button type="button" class="sb-st-btn ${idx === this.stationIdx ? 'active' : ''}" data-sb-station="${idx}">
          <span class="sb-st-num">${String(idx + 1).padStart(2, '0')}</span>
          <span class="sb-st-copy">
            <span class="sb-st-name">${st.name}</span>
            <span class="sb-st-meta">${st.date}</span>
          </span>
          ${STATION_TO_VR_IDX[idx] !== undefined ? '<span class="sb-vr-tag">实景</span>' : ''}
        </button>
      `
    ).join('');

    this.root.innerHTML = `
      <header class="scene-bar">
        <button data-sb-act="back">←　返回展馆</button><b>山河沙盘　/　3D</b>
        <nav>
          <button id="sb-btn-orbit" data-sb-act="toggle-orbit" class="active">环绕</button>
          <button data-sb-act="reset-cam">全程</button>
          <button data-sb-act="controls">图层</button>
          <button data-sb-act="notes">史料</button>
          <button data-sb-act="vr">全景</button>
          <button data-sb-act="cinema">纪录片</button>
          <button data-sb-act="fullscreen">全屏</button>
        </nav>
      </header>
      <div class="scene-caption terrain-caption"></div>
      <footer class="route-rail">
        <div><button id="sb-btn-play" data-sb-act="toggle-play">▶　沿线飞行</button>
          <input aria-label="行军进度" id="sb-timeline-slider" type="range" min="0" max="1000" value="1000" />
          <strong id="sb-day-val"></strong>
        </div>
        <nav>${stationsHtml}</nav>
      </footer>
      <aside class="sb-left-panel">
        <button data-sb-act="controls" class="panel-close" aria-label="关闭">×</button>
        <div class="sb-block">
          <div class="sb-block-head">
            <span><i>01</i>地形起伏</span>
            <strong id="sb-elev-val">1.0× 地形倍率</strong>
          </div>
          <input id="sb-elev-slider" class="sb-slider" type="range" min="60" max="185" value="100" />
          <div class="sb-slider-foot">
            <span>0.6×</span>
            <span>1.0× 标准</span>
            <span>1.8×</span>
          </div>
        </div>

        <div class="sb-block">
          <div class="sb-block-head"><span><i>02</i>图层取舍</span><span>按需叠加</span></div>
          <div class="sb-layer-grid">
            <label class="sb-chk"><input type="checkbox" data-sb-layer="routes" checked /><span>行军路线</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="tactics" /><span>敌我态势</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="rivers" checked /><span>江河峡谷</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="borders" /><span>省区边界</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="markers" checked /><span>坐标锚点</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="callouts" checked /><span>地名牌</span></label>
          </div>
        </div>

        </aside>
      <aside class="sb-right-panel">
        <button data-sb-act="notes" class="panel-close" aria-label="关闭">×</button>
        <div class="sb-rp-label">战役考据 / BATTLE NOTE</div>
        <div class="sb-rp-kicker" id="sb-rp-date"></div>
        <h3 class="sb-rp-title" id="sb-rp-title"></h3>
        <div class="sb-rp-metrics">
          <div><span>当前海拔</span><strong id="sb-rp-alt">--</strong></div>
          <div><span>红军兵力</span><strong id="sb-rp-red" class="red">--</strong></div>
          <div><span>围堵敌军</span><strong id="sb-rp-blue" class="blue">--</strong></div>
        </div>
        <div class="sb-rp-ratio" id="sb-rp-ratio"></div>
        <p class="sb-rp-summary" id="sb-rp-summary"></p>
        <div class="sb-rp-compare">
          <div class="sb-cmp red" id="sb-rp-equip-red"></div>
          <div class="sb-cmp blue" id="sb-rp-equip-blue"></div>
        </div>
        <div class="sb-rp-diary" id="sb-rp-diary"></div>
        <button type="button" class="sb-vr-jump hidden" id="sb-btn-vr-jump" data-sb-act="jump-station-vr">
          进入本站 360° 实景
        </button>
      </aside>

      `;
  }

  _updateInspector(idx) {
    this.stationIdx = idx;
    const st = STATIONS[idx];
    if (!st) return;

    const vs = st.vs || {};
    const caption=this.root.querySelector('.terrain-caption');
    caption.innerHTML = this.overview
      ? '<small>1934.10　 ───　 1936.10</small><h2>万里征程</h2><p>二万五千里　·　长征路线示意</p>'
      : `<small>第 0${idx+1} 站　 ───　 ${st.date}</small><h2>${st.name}</h2><p>${st.location}　·　海拔 ${st.elevation} 米</p>`;
    caption.animate([{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'none'}],{duration:600});
    if(!this.overview) this.root.querySelectorAll('.sb-st-btn')[idx]?.scrollIntoView({block:'nearest',inline:'nearest'});
    this.root.querySelectorAll('.sb-st-btn').forEach((b, i) => b.classList.toggle('active', i === idx));
    this.root.querySelector('#sb-rp-date').textContent = `节点 0${idx + 1} · ${st.date} · ${st.location || ''}`;
    this.root.querySelector('#sb-rp-title').textContent = st.name;
    this.root.querySelector('#sb-rp-alt').textContent = `${st.elevation ?? '--'} m`;
    this.root.querySelector('#sb-rp-red').textContent = vs.redText || '--';
    this.root.querySelector('#sb-rp-blue').textContent = vs.blueText || '--';
    this.root.querySelector('#sb-rp-ratio').textContent = `敌我兵力态势：${vs.ratio || '--'} · ${st.battleStamp || ''}`;
    this.root.querySelector('#sb-rp-summary').textContent = st.summary || '';
    this.root.querySelector('#sb-rp-equip-red').textContent = `红军装备：${vs.redEquip || ''}`;
    this.root.querySelector('#sb-rp-equip-blue').textContent = `敌军配置：${vs.blueEquip || ''}`;
    this.root.querySelector('#sb-rp-diary').textContent = st.diary || '';

    const vrBtn = this.root.querySelector('#sb-btn-vr-jump');
    if (vrBtn) {
      const hasVr = STATION_TO_VR_IDX[idx] !== undefined;
      vrBtn.classList.toggle('hidden', !hasVr);
      if (hasVr) vrBtn.textContent = `进入「${st.name}」360° 实景`;
    }
  }

  _applyTimeline(t01, focusCamera = false) {
    this.progress = Math.max(0, Math.min(1, t01));
    const pos=this.progress*(STATIONS.length-1);
    const a=STATIONS[Math.floor(pos)], b=STATIONS[Math.ceil(pos)];
    const lerp=key=>Math.round(a[key]+(b[key]-a[key])*(pos%1));
    const day=lerp('days'), li=lerp('distanceLi');
    const dayEl = this.root.querySelector('#sb-day-val');
    if (dayEl) dayEl.textContent = `${a===b?"":"约 "}第 ${day} 昼夜 · ${li.toLocaleString()} 里`;

    const stg = this.getStage?.();
    if (!stg) return;

    const stIdx = Math.min(STATIONS.length - 1, Math.round(this.progress * (STATIONS.length - 1)));
    const leavingOverview=this.overview;
    this.overview=false;
    if(leavingOverview) stg.sandtable.clearTacticalArrows();
    stg.sandtable.setContinuousProgress(this.progress);
    stg.sandtable.mark(this.progress);
    if(!focusCamera) {
      stg.followRoute(this.progress,Math.sin(this.progress*7)*.48,42,27,!this.autoPlaying);
      if(!this.autoPlaying) stg._setCallouts(STATION_PRESET[stIdx]);
    }

    // 根据推演阶段自动点亮对应立体围堵箭头
    if (stIdx !== this.stationIdx || focusCamera || leavingOverview) {
      const preset = STATION_PRESET[stIdx];
      if (this.layers.tactics) {
        if (preset === 'yudu') stg.sandtable.showYuduTactics(true);
        else if (preset === 'xiangjiang') stg.sandtable.showXiangjiangTactics(true);
        else if (preset === 'chishui') stg.sandtable.showChishuiTactics(true);
        else if (preset === 'huining') stg.sandtable.showHuiningTactics(true);
        else stg.sandtable.clearTacticalArrows();
      }
      this._updateInspector(stIdx);
      if (focusCamera) {
        stg.enterTerrain(stIdx, preset, false, false, false);
        const wp=stg.sandtable.mark(this.progress);
        stg._flyCamera({x:wp.x+8,y:wp.y+23,z:wp.z+33},{x:wp.x,y:wp.y+1,z:wp.z},1.5,'power2.inOut');
        stg.sandtable.setContinuousProgress(this.progress);
      }
    }
  }

  _stopAutoPlay() {
    this.autoPlaying = false;
    cancelAnimationFrame(this.playRaf);
    this.root.classList.remove('flying');
    if(this.active && !this.overview) this.getStage()._setCallouts(STATION_PRESET[this.stationIdx]);
    if(this.active) this.getStage().setSandboxOptions({autoOrbit:this.autoOrbit});
    const btn = this.root.querySelector('#sb-btn-play');
    if (btn) btn.textContent = '▶　沿线飞行';
  }

  _startAutoPlay() {
    this.autoPlaying = true;
    this.getStage().resetSandboxOverview(true);
    this.getStage().setSandboxOptions({autoOrbit:false});
    this.root.classList.remove('controls','notes');
    this.root.classList.add('flying');
    if (this.progress >= 0.99) this.progress = 0;
    const btn = this.root.querySelector('#sb-btn-play');
    if (btn) btn.textContent = 'Ⅱ　暂停飞行';
    this.lastPlayTs = performance.now();

    const step = (now) => {
      if (!this.autoPlaying || !this.active) return;
      const dt = Math.min(0.05, (now - this.lastPlayTs) / 1000);
      this.lastPlayTs = now;
      const nextP = Math.min(1, this.progress + dt / 44);
      const slider = this.root.querySelector('#sb-timeline-slider');
      if (slider) slider.value = String(Math.round(nextP * 1000));
      this._applyTimeline(nextP, false);
      if (nextP >= 1) {
        this._stopAutoPlay();
        return;
      }
      this.playRaf = requestAnimationFrame(step);
    };
    this.playRaf = requestAnimationFrame(step);
  }

  _bindEvents() {
    window.addEventListener('keydown',e=>{
      if(!this.active || e.target.matches('input')) return;
      if(e.key==='Escape'){
        if(this.root.matches('.controls,.notes')) this.root.classList.remove('controls','notes');
        else this.onBackToExhibition();
      }
      if(e.code==='Space') {e.preventDefault();this.root.querySelector('#sb-btn-play').click()}
      const delta=['ArrowRight','PageDown'].includes(e.key)?1:['ArrowLeft','PageUp'].includes(e.key)?-1:0;
      if(delta) {
        e.preventDefault();
        const i=this.overview ? (delta>0?0:8) : (this.stationIdx+delta+9)%9;
        this.root.querySelectorAll('.sb-st-btn')[i].click();
      }
    });
    this.root.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'sb-timeline-slider') {
        this._stopAutoPlay();
        this._applyTimeline(Number(t.value) / 1000, false);
      } else if (t.id === 'sb-elev-slider') {
        this.elevationScale = Number(t.value) / 100;
        const lbl = this.root.querySelector('#sb-elev-val');
        if (lbl) lbl.textContent = `${this.elevationScale.toFixed(1)}× 立体高程`;
        const stg=this.getStage();
        stg.setSandboxOptions({ elevationScale:this.elevationScale });
        stg.sandtable.mark(this.progress);
        stg._setCallouts(this.overview?'overview':STATION_PRESET[this.stationIdx]);
      }
    });

    this.root.addEventListener('change', (e) => {
      const chk = e.target.closest('input[data-sb-layer]');
      if (!chk) return;
      const key = chk.dataset.sbLayer;
      this.layers[key] = chk.checked;
      this.getStage?.()?.setSandboxOptions({
        layers: this.layers,
        showCallouts: this.layers.callouts,
      });
    });

    this.root.addEventListener('click', (e) => {
      const stBtn = e.target.closest('[data-sb-station]');
      if (stBtn) {
        this.root.classList.remove('controls');
        this._stopAutoPlay();
        const idx = Number(stBtn.dataset.sbStation);
        const p = idx / (STATIONS.length - 1);
        const slider = this.root.querySelector('#sb-timeline-slider');
        if (slider) slider.value = String(Math.round(p * 1000));
        this._applyTimeline(p, true);
        return;
      }

      const actBtn = e.target.closest('[data-sb-act]');
      if (!actBtn) return;
      const act = actBtn.dataset.sbAct;
      if(act==='notes'||act==='controls') {
        this.root.classList.remove(act==='notes'?'controls':'notes');
        this.root.classList.toggle(act);
      } else if(act==='fullscreen') {
        if(document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.();
      } else if (act === 'back') this.onBackToExhibition?.();
      else if (act === 'cinema') this.onLaunchCinema?.();
      else if (act === 'vr') this.onOpenVr?.(0);
      else if (act === 'quiz') this.onOpenQuiz?.();
      else if (act === 'jump-station-vr') {
        const vrIdx = STATION_TO_VR_IDX[this.stationIdx];
        if (vrIdx !== undefined) this.onOpenVr?.(vrIdx);
      } else if (act === 'toggle-play') {
        if (this.autoPlaying) this._stopAutoPlay();
        else this._startAutoPlay();
      } else if (act === 'toggle-orbit') {
        this._stopAutoPlay();
        this.autoOrbit = !this.autoOrbit;
        actBtn.classList.toggle('active', this.autoOrbit);
        this.getStage?.()?.setSandboxOptions({ autoOrbit: this.autoOrbit });
      } else if (act === 'reset-cam') {
        this._stopAutoPlay();
        this.show(false);
      }
    });
  }

  show(immediate = false) {
    this.active = true;
    this.overview=true;
    this.progress=1;
    this.stationIdx=8;
    this.root.classList.remove('controls','notes');
    this.root.querySelector('#sb-timeline-slider').value=1000;
    this.root.querySelector('#sb-day-val').textContent='第 744 昼夜 · 25,000 里';
    this.root.classList.add('active');
    this.root.setAttribute('aria-hidden', 'false');
    const stg = this.getStage?.();
    if (stg) {
      stg.setSandboxOptions({
        autoOrbit: this.autoOrbit,
        showCallouts: this.layers.callouts,
        elevationScale: this.elevationScale,
        layers: this.layers,
      });
      stg.resetSandboxOverview(immediate);
      stg.sandtable.setContinuousProgress(this.progress);
      stg.sandtable.showHuiningTactics(true);
      stg.sandtable.mark(1);
      if(!this.boundDrag){
        this.boundDrag=true;
        stg.controls.addEventListener('start',()=>{if(this.active) this._stopAutoPlay()});
      }
    }
    this._updateInspector(this.stationIdx);
  }

  hide() {
    if(!this.active) return;
    this.active = false;
    this._stopAutoPlay();
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
    // 退出推演台时恢复标准地形倍率与全图层，避免影响纪录片放映
    const stg = this.getStage?.();
    if (stg) {
      stg.sandtable.standard.visible=false;
      stg.setSandboxOptions({
        autoOrbit: true,
        showCallouts: true,
        elevationScale: 1.0,
        layers: { routes: true, tactics: true, rivers: true, borders: true, markers: true },
      });
    }
  }
}
