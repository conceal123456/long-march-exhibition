/**
 * 红军长征交互式数字展馆 — 主交互控制器（升级版）
 * 新增：电影级战术加载画面、纪录片开场序幕、实景油画动态氛围底图、全屏影像鉴赏 Lightbox (P)、入党积极分子结语页 (E)
 */
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  /**
   * 复古胶片感兜底插画（当图片文件缺失时优雅回退，绝不出现破图）
   */
  function buildVintageFilmSVG(st) {
    return `
      <svg class="photo-fallback-svg" viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
        <rect width="360" height="200" fill="#0E1015"/>
        <g stroke="#C8A96A" stroke-width="0.7" opacity="0.24">
          <line x1="0" y1="66" x2="360" y2="66"/><line x1="0" y1="133" x2="360" y2="133"/>
          <line x1="120" y1="0" x2="120" y2="200"/><line x1="240" y1="0" x2="240" y2="200"/>
        </g>
        <text x="180" y="96" fill="#E8E2D5" font-family="serif" font-size="20" text-anchor="middle" letter-spacing="4">${st.name}</text>
        <text x="180" y="120" fill="#C8A96A" font-family="monospace" font-size="10" text-anchor="middle">${st.fullDate} · ${st.elevation}M</text>
      </svg>
    `;
  }

  function animateCounter(elNode, fromVal, toVal, duration = 680, formatter = (v) => Math.round(v).toLocaleString()) {
    const start = performance.now();
    if (elNode._rafId) cancelAnimationFrame(elNode._rafId);

    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      const val = fromVal + (toVal - fromVal) * eased;
      elNode.textContent = formatter(val);
      if (p < 1) {
        elNode._rafId = requestAnimationFrame(tick);
      } else {
        elNode._rafId = null;
      }
    };
    elNode._rafId = requestAnimationFrame(tick);
  }

  class ElevationChart {
    constructor(svgEl, profileData, stations, onSelectStation) {
      this.svg = svgEl;
      this.profile = profileData;
      this.stations = stations;
      this.onSelectStation = onSelectStation;

      this.W = 1200;
      this.H = 66;
      this.padL = 42;
      this.padR = 16;
      this.padT = 10;
      this.padB = 10;
      this.maxElev = 4500;

      this.points = [];
      this.cursorX = this.padL;
      this.cursorY = this.H - this.padB;
      this.targetX = this.padL;
      this.targetY = this.H - this.padB;

      this._build();
    }

    _coord(idx, elev) {
      const usableW = this.W - this.padL - this.padR;
      const usableH = this.H - this.padT - this.padB;
      const x = this.padL + (idx / (this.profile.length - 1)) * usableW;
      const y = this.padT + (1 - Math.min(elev, this.maxElev) / this.maxElev) * usableH;
      return { x, y };
    }

    _build() {
      this.svg.setAttribute('viewBox', `0 0 ${this.W} ${this.H}`);
      this.svg.setAttribute('preserveAspectRatio', 'none');
      this.svg.innerHTML = '';

      const defs = document.createElementNS(SVG_NS, 'defs');
      defs.innerHTML = `
        <linearGradient id="elevAreaBgGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#C8A96A" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#C8A96A" stop-opacity="0.01"/>
        </linearGradient>
        <linearGradient id="elevAreaActiveGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#E04248" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#B8292F" stop-opacity="0.05"/>
        </linearGradient>
        <clipPath id="elevProgressClip">
          <rect id="elev-clip-rect" x="0" y="0" width="${this.padL}" height="${this.H}"/>
        </clipPath>
      `;
      this.svg.appendChild(defs);

      [0, 2000, 4000].forEach((alt) => {
        const y = this._coord(0, alt).y;
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', this.padL);
        line.setAttribute('y1', y);
        line.setAttribute('x2', this.W - this.padR);
        line.setAttribute('y2', y);
        line.setAttribute('class', 'elev-grid-line');
        this.svg.appendChild(line);

        const lbl = document.createElementNS(SVG_NS, 'text');
        lbl.setAttribute('x', this.padL - 6);
        lbl.setAttribute('y', y + 3);
        lbl.setAttribute('text-anchor', 'end');
        lbl.setAttribute('class', 'elev-axis-label');
        lbl.textContent = alt === 0 ? '0m' : `${alt}m`;
        this.svg.appendChild(lbl);
      });

      this.points = this.profile.map((pt, i) => ({ ...pt, ...this._coord(i, pt.elev) }));
      const baseY = this.H - this.padB;

      let lineD = `M ${this.points[0].x.toFixed(1)},${this.points[0].y.toFixed(1)}`;
      for (let i = 0; i < this.points.length - 1; i++) {
        const p1 = this.points[i];
        const p2 = this.points[i + 1];
        const cx = ((p1.x + p2.x) * 0.5).toFixed(1);
        lineD += ` C ${cx},${p1.y.toFixed(1)} ${cx},${p2.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
      }
      const areaD = `${lineD} L ${this.points[this.points.length - 1].x.toFixed(1)},${baseY} L ${this.points[0].x.toFixed(1)},${baseY} Z`;

      const bgArea = document.createElementNS(SVG_NS, 'path');
      bgArea.setAttribute('d', areaD);
      bgArea.setAttribute('class', 'elev-area-bg');
      this.svg.appendChild(bgArea);

      const bgLine = document.createElementNS(SVG_NS, 'path');
      bgLine.setAttribute('d', lineD);
      bgLine.setAttribute('class', 'elev-line-bg');
      this.svg.appendChild(bgLine);

      const activeGroup = document.createElementNS(SVG_NS, 'g');
      activeGroup.setAttribute('clip-path', 'url(#elevProgressClip)');
      const actArea = document.createElementNS(SVG_NS, 'path');
      actArea.setAttribute('d', areaD);
      actArea.setAttribute('class', 'elev-area-active');
      activeGroup.appendChild(actArea);

      const actLine = document.createElementNS(SVG_NS, 'path');
      actLine.setAttribute('d', lineD);
      actLine.setAttribute('class', 'elev-line-active');
      activeGroup.appendChild(actLine);
      this.svg.appendChild(activeGroup);

      [23, 28].forEach((idx) => {
        const p = this.points[idx];
        const tag = document.createElementNS(SVG_NS, 'text');
        tag.setAttribute('x', p.x);
        tag.setAttribute('y', Math.max(8.5, p.y - 4));
        tag.setAttribute('class', 'elev-peak-tag');
        tag.textContent = `${p.label} ${p.elev}m`;
        this.svg.appendChild(tag);
      });

      this.points.forEach((p) => {
        if (typeof p.stationIdx === 'number') {
          const dot = document.createElementNS(SVG_NS, 'circle');
          dot.setAttribute('cx', p.x);
          dot.setAttribute('cy', p.y);
          dot.setAttribute('r', '3.0');
          dot.setAttribute('fill', '#C8A96A');
          dot.setAttribute('stroke', '#0D0F12');
          dot.setAttribute('stroke-width', '1');
          dot.style.cursor = 'pointer';
          dot.addEventListener('click', () => this.onSelectStation(p.stationIdx));
          this.svg.appendChild(dot);
        }
      });

      this.cursorLine = document.createElementNS(SVG_NS, 'line');
      this.cursorLine.setAttribute('y1', this.padT - 2);
      this.cursorLine.setAttribute('y2', baseY + 2);
      this.cursorLine.setAttribute('class', 'elev-cursor-line');
      this.svg.appendChild(this.cursorLine);

      this.cursorDot = document.createElementNS(SVG_NS, 'circle');
      this.cursorDot.setAttribute('r', '4.4');
      this.cursorDot.setAttribute('class', 'elev-cursor-dot');
      this.svg.appendChild(this.cursorDot);

      this.clipRect = this.svg.querySelector('#elev-clip-rect');
    }

    setStation(stationIdx, instant = false) {
      const st = this.stations[stationIdx];
      const pt = this.points[st.elevIndex] || this.points[0];
      this.targetX = pt.x;
      this.targetY = pt.y;

      if (instant) {
        this.cursorX = this.targetX;
        this.cursorY = this.targetY;
        this._renderCursor();
        return;
      }

      if (this._animId) cancelAnimationFrame(this._animId);
      const step = () => {
        this.cursorX += (this.targetX - this.cursorX) * 0.14;
        this.cursorY += (this.targetY - this.cursorY) * 0.14;
        this._renderCursor();

        if (Math.abs(this.targetX - this.cursorX) > 0.3 || Math.abs(this.targetY - this.cursorY) > 0.3) {
          this._animId = requestAnimationFrame(step);
        } else {
          this.cursorX = this.targetX;
          this.cursorY = this.targetY;
          this._renderCursor();
          this._animId = null;
        }
      };
      this._animId = requestAnimationFrame(step);
    }

    _renderCursor() {
      this.cursorLine.setAttribute('x1', this.cursorX.toFixed(1));
      this.cursorLine.setAttribute('x2', this.cursorX.toFixed(1));
      this.cursorDot.setAttribute('cx', this.cursorX.toFixed(1));
      this.cursorDot.setAttribute('cy', this.cursorY.toFixed(1));
      if (this.clipRect) {
        this.clipRect.setAttribute('width', this.cursorX.toFixed(1));
      }
    }
  }

  /**
   * 电影级开场战术档案加载序列（真实预加载 9 张历史战役实景图片）
   */
  function runBootPreloader(stations, onReady) {
    const loader = document.getElementById('boot-preloader');
    const barFill = document.getElementById('boot-bar-fill');
    const pctEl = document.getElementById('boot-pct');
    const statusEl = document.getElementById('boot-status-text');
    const logsEl = document.getElementById('boot-logs');
    const curtainBg = document.getElementById('curtain-bg-image');

    const stages = [
      { p: 24, status: 'LOADING ARCHIVE TELEMETRY...', log: '[01] 载入 1934—1936 中央红军战略转移核心档案' },
      { p: 52, status: 'CALIBRATING TOPOGRAPHIC MAP...', log: '[02] 校准中国中西部 34 省界轮廓与高程等高线' },
      { p: 82, status: 'DECRYPTING BATTLE PLATES (9/9)...', log: '[03] 预加载九大战役历史油画影像与口述实录' },
      { p: 100, status: 'SYSTEM READY · ARCHIVE ONLINE', log: '[04] 初始化大气粒子引擎与动态海拔剖面 · 就绪' }
    ];

    // 真实预加载 9 张实景图，避免切换站点时闪烁
    const heroPhoto = stations[6]?.photo || stations[0]?.photo;
    if (curtainBg && heroPhoto) {
      curtainBg.style.backgroundImage = `url("${heroPhoto}")`;
    }
    stations.forEach((s) => {
      const pre = new Image();
      pre.src = s.photo;
    });

    let stepIdx = 0;
    const renderStage = () => {
      if (stepIdx >= stages.length) {
        setTimeout(() => {
          loader.classList.add('done');
          if (onReady) onReady();
        }, 380);
        return;
      }
      const stg = stages[stepIdx];
      barFill.style.width = `${stg.p}%`;
      pctEl.textContent = `${stg.p}%`;
      statusEl.textContent = stg.status;

      const line = document.createElement('div');
      line.className = 'boot-log-line active';
      line.textContent = stg.log;
      logsEl.querySelectorAll('.boot-log-line').forEach((n) => n.classList.remove('active'));
      logsEl.appendChild(line);

      stepIdx++;
      setTimeout(renderStage, stepIdx === stages.length ? 420 : 480);
    };

    setTimeout(renderStage, 180);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const data = window.LONG_MARCH_DATA;
    if (!data) return;

    let currentIdx = 0;
    let drawerHidden = false;
    let curtainDismissed = false;
    let lightboxOpen = false;
    let epilogueOpen = false;
    let autoCruise = false;
    let cruiseTimer = null;
    let cruiseStartTs = 0;
    const CRUISE_INTERVAL_MS = 6800;

    const hudPrev = { li: 0, days: 0, prov: 0 };

    // DOM 引用
    const hudLiEl = document.getElementById('hud-distance-li');
    const hudKmEl = document.getElementById('hud-distance-km');
    const hudBarEl = document.getElementById('hud-distance-bar');
    const hudDaysEl = document.getElementById('hud-days');
    const hudProvEl = document.getElementById('hud-provinces');

    const sceneBackdrop = document.getElementById('scene-backdrop');
    const vignetteOverlay = document.getElementById('vignette-overlay');
    const battleBanner = document.getElementById('map-battle-banner');
    const bannerMeta = document.getElementById('banner-meta');
    const bannerTitle = document.getElementById('banner-title');
    const bannerStamp = document.getElementById('banner-stamp');

    const weatherTextEl = document.getElementById('weather-text');
    const elevReadoutStation = document.getElementById('elev-current-station');
    const elevReadoutAlt = document.getElementById('elev-current-alt');
    const elevReadoutDiff = document.getElementById('elev-current-diff');

    const openingCurtain = document.getElementById('opening-curtain');
    const btnEnterSandtable = document.getElementById('btn-enter-sandtable');
    const btnCurtainToggle = document.getElementById('btn-curtain');
    const btnOverview = document.getElementById('btn-overview');
    const btnCruise = document.getElementById('btn-cruise');
    const btnDrawer = document.getElementById('btn-drawer');
    const btnFullscreen = document.getElementById('btn-fullscreen');
    const btnHelp = document.getElementById('btn-help');
    const helpModal = document.getElementById('shortcut-modal');
    const cruiseBar = document.getElementById('cruise-progress-bar');

    const btnPrev = document.getElementById('btn-prev');
    const btnNext = document.getElementById('btn-next');
    const timelineStrip = document.getElementById('timeline-strip');

    // Lightbox & Epilogue 引用
    const lightbox = document.getElementById('cinema-lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxKicker = document.getElementById('lightbox-kicker');
    const lightboxTitle = document.getElementById('lightbox-title');
    const lightboxQuote = document.getElementById('lightbox-quote');
    const btnLightboxClose = document.getElementById('btn-lightbox-close');

    const epilogueModal = document.getElementById('epilogue-modal');
    const btnEpilogueClose = document.getElementById('btn-epilogue-close');
    const btnEpilogueRestart = document.getElementById('btn-epilogue-restart');

    // 初始化三大引擎
    const particles = new window.AtmosphereEngine(document.getElementById('particle-canvas'));
    const map = new window.TacticalMap(
      document.getElementById('tactical-map'),
      data,
      (idx) => {
        stopCruise();
        goToStation(idx);
      }
    );
    const elevChart = new ElevationChart(
      document.getElementById('elevation-svg'),
      data.elevationProfile,
      data.stations,
      (idx) => {
        stopCruise();
        goToStation(idx);
      }
    );

    const timelinePills = data.stations.map((st, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'timeline-pill';
      btn.innerHTML = `
        <span class="pill-idx">0${st.index}</span>
        <span class="pill-name">${st.name}</span>
        <span class="pill-date">${st.date}</span>
      `;
      btn.addEventListener('click', () => {
        stopCruise();
        goToStation(idx);
      });
      timelineStrip.appendChild(btn);
      return btn;
    });

    function updateAmbientMood(st) {
      if (sceneBackdrop) {
        sceneBackdrop.style.backgroundImage = `url("${st.photo}")`;
      }
      if (vignetteOverlay) {
        vignetteOverlay.classList.remove('mood-fire', 'mood-snow', 'mood-fog', 'mood-gold');
        if (st.weather === 'xiangjiang_sparks' || st.weather === 'luding_sparks') {
          vignetteOverlay.classList.add('mood-fire');
        } else if (st.weather === 'jiajin_snow') {
          vignetteOverlay.classList.add('mood-snow');
        } else if (st.weather === 'songpan_fog') {
          vignetteOverlay.classList.add('mood-fog');
        } else if (st.weather === 'huining_gold' || st.weather === 'zunyi_lamplight') {
          vignetteOverlay.classList.add('mood-gold');
        }
      }
      if (battleBanner) {
        bannerMeta.textContent = `${st.code} · ${st.fullDate} · ${st.coordText}`;
        bannerTitle.textContent = st.name;
        bannerStamp.textContent = st.battleStamp || st.subtitle;
        battleBanner.classList.remove('banner-animate');
        void battleBanner.offsetWidth;
        battleBanner.classList.add('banner-animate');
      }
    }

    function openLightbox() {
      const st = data.stations[currentIdx];
      lightboxImg.src = st.photo;
      lightboxImg.alt = st.name;
      lightboxKicker.textContent = `${st.code} · ${st.fullDate} · 海拔 ${st.elevation.toLocaleString()}m · ${st.location}`;
      lightboxTitle.textContent = `${st.name} — ${st.subtitle}`;
      lightboxQuote.textContent = `${st.diary}  （${st.diarySource}）`;
      lightboxOpen = true;
      lightbox.classList.add('open');
    }

    function closeLightbox() {
      lightboxOpen = false;
      lightbox.classList.remove('open');
    }

    function openEpilogue() {
      stopCruise();
      epilogueOpen = true;
      epilogueModal.classList.add('open');
    }

    function closeEpilogue() {
      epilogueOpen = false;
      epilogueModal.classList.remove('open');
    }

    function renderDrawer(st) {
      document.getElementById('drawer-stage-code').textContent = `${st.code} / 09`;
      document.getElementById('drawer-location').textContent = st.location;
      document.getElementById('drawer-name').textContent = st.name;
      document.getElementById('drawer-subtitle').textContent = st.subtitle;

      document.getElementById('tel-date').textContent = st.fullDate;
      document.getElementById('tel-coord').textContent = st.coordText;
      document.getElementById('tel-dist').textContent = `${st.distanceKm.toLocaleString()} km (${st.distanceLi.toLocaleString()}里)`;
      document.getElementById('tel-elev').textContent = `${st.elevation.toLocaleString()} m`;

      document.getElementById('drawer-summary').textContent = st.summary;
      document.getElementById('drawer-diary').textContent = st.diary;
      document.getElementById('drawer-diary-src').textContent = st.diarySource;
      document.getElementById('drawer-step-ind').textContent = `0${st.index} / 09`;

      const photoContainer = document.getElementById('photo-container');
      photoContainer.innerHTML = '';

      const img = document.createElement('img');
      img.alt = st.name;
      img.src = st.photo;
      img.onerror = () => {
        photoContainer.innerHTML = buildVintageFilmSVG(st);
        appendPhotoCaption(photoContainer, st);
      };
      photoContainer.appendChild(img);

      const expandPill = document.createElement('span');
      expandPill.className = 'photo-expand-pill';
      expandPill.textContent = '⛶ 全屏鉴赏 [P]';
      photoContainer.appendChild(expandPill);

      appendPhotoCaption(photoContainer, st);
      photoContainer.onclick = () => openLightbox();

      const body = document.getElementById('drawer-body');
      body.classList.remove('drawer-fade-in');
      void body.offsetWidth;
      body.classList.add('drawer-fade-in');

      btnPrev.disabled = currentIdx === 0;
      if (currentIdx === data.stations.length - 1) {
        btnNext.disabled = false;
        btnNext.textContent = '长征结语 →';
        btnNext.classList.remove('primary');
        btnNext.classList.add('gold');
      } else {
        btnNext.disabled = false;
        btnNext.textContent = '下一站 →';
        btnNext.classList.remove('gold');
        btnNext.classList.add('primary');
      }
    }

    function appendPhotoCaption(container, st) {
      const cap = document.createElement('div');
      cap.className = 'photo-caption-bar';
      cap.innerHTML = `
        <span>${st.photoCaption}</span>
        <span class="film-badge">${st.keyStatValue}</span>
      `;
      container.appendChild(cap);
    }

    function updateHUD(st) {
      animateCounter(hudLiEl, hudPrev.li, st.distanceLi, 750, (v) => Math.round(v).toLocaleString());
      animateCounter(hudDaysEl, hudPrev.days, st.days, 700, (v) => Math.round(v).toLocaleString());
      animateCounter(hudProvEl, hudPrev.prov, st.provinces, 600, (v) => String(Math.round(v)).padStart(2, '0'));

      hudKmEl.textContent = `${st.distanceKm.toLocaleString()} km`;
      hudBarEl.style.width = `${Math.min(100, (st.distanceLi / 25000) * 100).toFixed(1)}%`;

      hudPrev.li = st.distanceLi;
      hudPrev.days = st.days;
      hudPrev.prov = st.provinces;

      weatherTextEl.textContent = `气象态势 · ${st.weatherLabel}`;
      elevReadoutStation.textContent = `${st.name} (${st.date})`;
      elevReadoutAlt.textContent = `${st.elevation.toLocaleString()} m`;

      const diffFromStart = st.elevation - data.stations[0].elevation;
      elevReadoutDiff.textContent = diffFromStart >= 0 ? `+${diffFromStart.toLocaleString()} m` : `${diffFromStart.toLocaleString()} m`;
    }

    function goToStation(index, instant = false) {
      const clamped = Math.max(0, Math.min(data.stations.length - 1, index));
      currentIdx = clamped;
      const st = data.stations[clamped];

      btnOverview.classList.remove('active');
      map.setStation(clamped, instant);
      elevChart.setStation(clamped, instant);
      particles.setMode(st.weather);
      updateAmbientMood(st);
      updateHUD(st);
      renderDrawer(st);

      if (lightboxOpen) {
        openLightbox();
      }

      timelinePills.forEach((pill, i) => {
        pill.classList.toggle('active', i === clamped);
        pill.classList.toggle('visited', i <= clamped);
      });
    }

    function enterSandtable() {
      if (curtainDismissed) return;
      curtainDismissed = true;
      openingCurtain.classList.add('dismissed');
      goToStation(0, false);
    }

    function showCurtain() {
      stopCruise();
      closeLightbox();
      closeEpilogue();
      curtainDismissed = false;
      openingCurtain.classList.remove('dismissed');
      particles.setMode('xiangjiang_sparks');
    }

    function toggleDrawer() {
      drawerHidden = !drawerHidden;
      document.body.classList.toggle('drawer-hidden', drawerHidden);
      btnDrawer.classList.toggle('active', drawerHidden);
      map.setDrawerHidden(drawerHidden);
    }

    function toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    }

    function startCruise() {
      if (!curtainDismissed) enterSandtable();
      autoCruise = true;
      btnCruise.classList.add('active');
      btnCruise.querySelector('.cruise-label').textContent = '停止巡航';
      cruiseStartTs = performance.now();

      const updateBar = () => {
        if (!autoCruise) {
          cruiseBar.style.width = '0%';
          return;
        }
        const elapsed = performance.now() - cruiseStartTs;
        const pct = Math.min(100, (elapsed / CRUISE_INTERVAL_MS) * 100);
        cruiseBar.style.width = `${pct.toFixed(1)}%`;

        if (elapsed >= CRUISE_INTERVAL_MS) {
          const next = (currentIdx + 1) % data.stations.length;
          goToStation(next);
          cruiseStartTs = performance.now();
        }
        cruiseTimer = requestAnimationFrame(updateBar);
      };
      cruiseTimer = requestAnimationFrame(updateBar);
    }

    function stopCruise() {
      if (!autoCruise) return;
      autoCruise = false;
      if (cruiseTimer) cancelAnimationFrame(cruiseTimer);
      cruiseTimer = null;
      cruiseBar.style.width = '0%';
      btnCruise.classList.remove('active');
      btnCruise.querySelector('.cruise-label').textContent = '自动巡航';
    }

    // 按钮事件绑定
    btnEnterSandtable.addEventListener('click', enterSandtable);
    btnCurtainToggle.addEventListener('click', showCurtain);
    btnLightboxClose.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });
    btnEpilogueClose.addEventListener('click', closeEpilogue);
    btnEpilogueRestart.addEventListener('click', () => {
      closeEpilogue();
      goToStation(0, false);
    });

    btnOverview.addEventListener('click', () => {
      stopCruise();
      const willBeOverview = !btnOverview.classList.contains('active');
      btnOverview.classList.toggle('active', willBeOverview);
      if (willBeOverview) map.focusOverview(false);
      else map.focusStation(currentIdx, false);
    });

    btnCruise.addEventListener('click', () => {
      if (autoCruise) stopCruise();
      else startCruise();
    });

    btnDrawer.addEventListener('click', toggleDrawer);
    btnFullscreen.addEventListener('click', toggleFullscreen);
    btnHelp.addEventListener('click', (e) => {
      e.stopPropagation();
      helpModal.classList.toggle('open');
      btnHelp.classList.toggle('active', helpModal.classList.contains('open'));
    });

    document.addEventListener('click', (e) => {
      if (helpModal.classList.contains('open') && !helpModal.contains(e.target)) {
        helpModal.classList.remove('open');
        btnHelp.classList.remove('active');
      }
    });

    btnPrev.addEventListener('click', () => {
      stopCruise();
      if (currentIdx > 0) goToStation(currentIdx - 1);
    });

    btnNext.addEventListener('click', () => {
      stopCruise();
      if (currentIdx < data.stations.length - 1) {
        goToStation(currentIdx + 1);
      } else {
        openEpilogue();
      }
    });

    // PPT 级翻页笔与键盘控制
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

      // 序幕未关闭时，按 Space / Enter / 右方向键直接进入沙盘
      if (!curtainDismissed) {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight' || e.code === 'PageDown') {
          e.preventDefault();
          enterSandtable();
        } else if (e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          toggleFullscreen();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (lightboxOpen) { closeLightbox(); return; }
        if (epilogueOpen) { closeEpilogue(); return; }
        if (helpModal.classList.contains('open')) {
          helpModal.classList.remove('open');
          btnHelp.classList.remove('active');
        }
        return;
      }

      if (epilogueOpen) return;

      if (e.code === 'ArrowRight' || e.code === 'Space' || e.code === 'PageDown') {
        e.preventDefault();
        stopCruise();
        if (currentIdx < data.stations.length - 1) {
          goToStation(currentIdx + 1);
        } else if (!lightboxOpen) {
          openEpilogue();
        }
      } else if (e.code === 'ArrowLeft' || e.code === 'PageUp') {
        e.preventDefault();
        stopCruise();
        if (currentIdx > 0) goToStation(currentIdx - 1);
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        if (lightboxOpen) closeLightbox();
        else openLightbox();
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        openEpilogue();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        toggleDrawer();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === '0') {
        e.preventDefault();
        stopCruise();
        btnOverview.click();
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        btnCruise.click();
      } else if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        stopCruise();
        goToStation(Number(e.key) - 1);
      } else if (e.key === '?' || e.key === '/') {
        e.preventDefault();
        helpModal.classList.toggle('open');
        btnHelp.classList.toggle('active', helpModal.classList.contains('open'));
      }
    });

    // 底层沙盘先就位全景状态，然后运行加载动画 -> 序幕海报
    map.focusOverview(true);
    particles.setMode('xiangjiang_sparks');
    runBootPreloader(data.stations, () => {
      // 预加载完成，序幕海报可见
    });
  });
})();
