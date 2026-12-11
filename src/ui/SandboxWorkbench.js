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
      tactics: true,
      rivers: true,
      borders: true,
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
      <header class="sb-topbar">
        <div class="sb-top-left">
          <button type="button" class="vr-btn" data-sb-act="back">← 实物展厅</button>
          <div class="vr-brand">
            <span class="lb-seal"></span>
            <span>铁血长征 · 3D 高程沙盘</span>
          </div>
        </div>
        <div class="sb-top-right">
          <button type="button" class="vr-btn active" id="sb-btn-orbit" data-sb-act="toggle-orbit">自动环绕</button>
          <button type="button" class="vr-btn" data-sb-act="reset-cam">重置视角</button>
          <span class="vr-sep"></span>
          <button type="button" class="vr-btn" data-sb-act="vr">360° 实景</button>
          <button type="button" class="vr-btn accent-red" data-sb-act="cinema">3D 纪录片</button>
          <button type="button" class="vr-btn" data-sb-act="quiz">随堂测验</button>
        </div>
      </header>

      <!-- 左侧 3D 控制台（仿专业 3D 参数化工作台） -->
      <aside class="sb-left-panel">
        <div class="sb-panel-lead">
          <span class="sb-panel-kicker">INTERACTIVE TERRAIN / 1934—1936</span>
          <p>沿时间轴推进，观察战局如何转折。</p>
          <div class="sb-guide" aria-label="推演步骤">
            <span><b>壹</b>选择节点</span>
            <span><b>贰</b>拖动时序</span>
            <span><b>叁</b>阅读考据</span>
          </div>
        </div>

        <div class="sb-block">
          <div class="sb-block-head">
            <span><i>01</i>行军时序</span>
            <strong id="sb-day-val">第 744 昼夜 · 25,000 里</strong>
          </div>
          <input id="sb-timeline-slider" class="sb-slider" type="range" min="0" max="1000" value="1000" />
          <div class="sb-slider-foot">
            <span>1934.10 于都</span>
            <button type="button" class="sb-play-btn" id="sb-btn-play" data-sb-act="toggle-play">动态推演</button>
            <span>1936.10 会宁</span>
          </div>
        </div>

        <div class="sb-block">
          <div class="sb-block-head">
            <span><i>02</i>地形起伏</span>
            <strong id="sb-elev-val">1.0× 真实高程</strong>
          </div>
          <input id="sb-elev-slider" class="sb-slider" type="range" min="60" max="185" value="100" />
          <div class="sb-slider-foot">
            <span>0.6×</span>
            <span>1.0× 标准</span>
            <span>1.8×</span>
          </div>
        </div>

        <div class="sb-block">
          <div class="sb-block-head"><span><i>03</i>图层取舍</span><span>按需叠加</span></div>
          <div class="sb-layer-grid">
            <label class="sb-chk"><input type="checkbox" data-sb-layer="routes" checked /><span>行军路线</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="tactics" checked /><span>敌我态势</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="rivers" checked /><span>江河峡谷</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="borders" checked /><span>省区边界</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="markers" checked /><span>坐标锚点</span></label>
            <label class="sb-chk"><input type="checkbox" data-sb-layer="callouts" checked /><span>地名牌</span></label>
          </div>
        </div>

        <div class="sb-block sb-stations-block">
          <div class="sb-block-head">
            <span><i>04</i>战役节点</span>
            <span>点击定位</span>
          </div>
          <div class="sb-st-list">${stationsHtml}</div>
        </div>
      </aside>

      <!-- 右侧态势与节点考据详情卡 -->
      <aside class="sb-right-panel">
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

      <div class="sb-bottom-hint">
        <span>拖拽旋转</span><i></i><span>滚轮缩放</span><i></i><span>拖动时序，推演二万五千里</span>
      </div>
    `;
  }

  _updateInspector(idx) {
    this.stationIdx = idx;
    const st = STATIONS[idx];
    if (!st) return;

    const vs = st.vs || {};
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
    const day = Math.round(this.progress * 744);
    const li = Math.round(this.progress * 25000);
    const dayEl = this.root.querySelector('#sb-day-val');
    if (dayEl) dayEl.textContent = `第 ${day} 昼夜 · ${li.toLocaleString()} 里`;

    const stg = this.getStage?.();
    if (!stg) return;

    const stIdx = Math.min(STATIONS.length - 1, Math.round(this.progress * (STATIONS.length - 1)));
    stg.sandtable.setContinuousProgress(this.progress);

    // 根据推演阶段自动点亮对应立体围堵箭头
    if (stIdx !== this.stationIdx || focusCamera) {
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
        stg.enterTerrain(stIdx, preset, false, true, false);
        stg.sandtable.setContinuousProgress(this.progress);
      }
    }
  }

  _stopAutoPlay() {
    this.autoPlaying = false;
    cancelAnimationFrame(this.playRaf);
    const btn = this.root.querySelector('#sb-btn-play');
    if (btn) btn.textContent = '动态推演';
  }

  _startAutoPlay() {
    this.autoPlaying = true;
    if (this.progress >= 0.99) this.progress = 0;
    const btn = this.root.querySelector('#sb-btn-play');
    if (btn) btn.textContent = '暂停推演';
    this.lastPlayTs = performance.now();

    const step = (now) => {
      if (!this.autoPlaying || !this.active) return;
      const dt = Math.min(0.05, (now - this.lastPlayTs) / 1000);
      this.lastPlayTs = now;
      const nextP = Math.min(1, this.progress + dt * 0.085); // ~12 秒完整推演 744 昼夜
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
    this.root.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'sb-timeline-slider') {
        this._stopAutoPlay();
        this._applyTimeline(Number(t.value) / 1000, false);
      } else if (t.id === 'sb-elev-slider') {
        this.elevationScale = Number(t.value) / 100;
        const lbl = this.root.querySelector('#sb-elev-val');
        if (lbl) lbl.textContent = `${this.elevationScale.toFixed(1)}× 立体高程`;
        this.getStage?.()?.setSandboxOptions({ elevationScale: this.elevationScale });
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
      if (act === 'back') this.onBackToExhibition?.();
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
        this.autoOrbit = !this.autoOrbit;
        actBtn.classList.toggle('active', this.autoOrbit);
        this.getStage?.()?.setSandboxOptions({ autoOrbit: this.autoOrbit });
      } else if (act === 'reset-cam') {
        this.getStage?.()?.resetSandboxOverview(false);
      }
    });
  }

  show(immediate = false) {
    this.active = true;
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
    }
    this._updateInspector(this.stationIdx);
  }

  hide() {
    this.active = false;
    this._stopAutoPlay();
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
    // 退出推演台时恢复标准地形倍率与全图层，避免影响纪录片放映
    const stg = this.getStage?.();
    if (stg) {
      stg.setSandboxOptions({
        autoOrbit: true,
        showCallouts: true,
        elevationScale: 1.0,
        layers: { routes: true, tactics: true, rivers: true, borders: true, markers: true },
      });
    }
  }
}
