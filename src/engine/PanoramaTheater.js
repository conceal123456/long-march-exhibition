import * as THREE from 'three';
import gsap from 'gsap';
import { PANORAMA_SCENES } from '../data/panoramaData.js';

const COMPASS_DIRS = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];

function formatHeading(lonDeg) {
  const norm = ((Math.round(lonDeg) % 360) + 360) % 360;
  const dir = COMPASS_DIRS[Math.round(norm / 45) % 8];
  return `朝向 ${String(norm).padStart(3, '0')}° · ${dir}`;
}

/**
 * 将球面角度 (yawDeg, pitchDeg) 转换为半径 r 的 3D 球内坐标
 * 与 SphereGeometry(500, 72, 48).scale(-1, 1, 1) 的贴图中心 (u=0.5 -> +X/-Z) 精确对齐
 */
function yawPitchToVec3(yawDeg, pitchDeg, radius = 420) {
  const phi = THREE.MathUtils.degToRad(90 - pitchDeg);
  // SphereGeometry 经度起始偏移对齐，使 yaw = 0° 精准正对全景图横向正中央 (u = 0.5)
  const theta = THREE.MathUtils.degToRad(yawDeg);
  return new THREE.Vector3(
    radius * Math.sin(phi) * Math.sin(theta),
    radius * Math.cos(phi),
    -radius * Math.sin(phi) * Math.cos(theta)
  );
}

/**
 * 360° VR 全景沉浸漫游剧场（对标博物馆级 VR 球面交互课件）
 * - Three.js SphereGeometry + BackSide 球内无缝等距柱状投影（base64 离线零报错）
 * - 支持鼠标/触屏 360° 惯性拖拽、滚轮视场缩放、自动慢速巡航、世界坐标锚定脉冲热点
 * - 左侧可折叠历史卷轴卡 + 右侧点击热点展开的实景考据卡 + 底部 4 境切镜条与方位罗盘
 */
export class PanoramaTheater {
  constructor(rootEl, { onBackToExhibition, onLaunchCinema, onOpenSandbox, onOpenQuiz }) {
    this.root = rootEl;
    this.onBackToExhibition = onBackToExhibition;
    this.onLaunchCinema = onLaunchCinema;
    this.onOpenSandbox = onOpenSandbox;
    this.onOpenQuiz = onOpenQuiz;

    this.active = false;
    this.initialized = false;
    this.sceneIdx = 0;
    this.autoRotate = true;
    this.showHotspots = true;
    this.showStoryPanel = true;
    this.activeHotspotId = null;

    // 相机球面欧拉角（平滑阻尼插值）
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.curYaw = 0;
    this.curPitch = 0;
    this.targetFov = 74;
    this.curFov = 74;
    this.dragging = false;
    this.hoveringHotspot = false;
    this.lastPtrX = 0;
    this.lastPtrY = 0;

    this.textureCache = new Map();
    this.hotspotNodes = [];
    this.rafId = 0;

    this._renderShell();
    this._bindUiEvents();
  }

  _renderShell() {
    const switcherHtml = PANORAMA_SCENES.map(
      (sc, idx) => `
        <button type="button" class="vr-scene-pill ${idx === 0 ? 'active' : ''}" data-vr-scene="${idx}">
          <span class="vr-pill-thumb" style="background-image:url('${sc.texture}')"></span>
          <span class="vr-pill-meta">
            <em>${sc.num} · ${sc.date}</em>
            <strong>${sc.name}</strong>
          </span>
        </button>
      `
    ).join('');

    this.root.innerHTML = `
      <div id="vr-canvas-wrap" class="vr-canvas-wrap"></div>
      <div id="vr-hotspot-layer" class="vr-hotspot-layer"></div>
      <div id="vr-fade-veil" class="vr-fade-veil"></div>

      <header class="vr-topbar">
        <div class="vr-top-left">
          <button type="button" class="vr-btn" data-vr-act="back">← 实物展厅</button>
          <div class="vr-brand">
            <span class="lb-seal"></span>
            <span>铁血长征 · 360° 实景沉浸漫游</span>
          </div>
        </div>
        <div class="vr-top-right">
          <button type="button" class="vr-btn active" id="vr-btn-auto" data-vr-act="toggle-auto">↻ 自动环视</button>
          <button type="button" class="vr-btn active" id="vr-btn-hotspots" data-vr-act="toggle-hotspots">✦ 实景热点</button>
          <button type="button" class="vr-btn active" id="vr-btn-story" data-vr-act="toggle-story">卷轴说明</button>
          <span class="vr-sep"></span>
          <button type="button" class="vr-btn accent-gold" data-vr-act="sandbox">🗺 3D 沙盘推演</button>
          <button type="button" class="vr-btn accent-red" data-vr-act="cinema">▶ 3D 纪录片</button>
          <button type="button" class="vr-btn" data-vr-act="quiz">📝 随堂测验</button>
          <button type="button" class="vr-btn" data-vr-act="fullscreen" title="全屏沉浸">⛶</button>
        </div>
      </header>

      <!-- 左侧历史卷轴面板（仿《杜甫·诗圣之路》左翼毛玻璃卡） -->
      <aside id="vr-story-card" class="vr-story-card">
        <div class="vr-sc-kicker" id="vr-sc-loc"></div>
        <h2 class="vr-sc-title" id="vr-sc-title"></h2>
        <div class="vr-sc-rule"></div>
        <div class="vr-sc-poem-title" id="vr-sc-poem-title"></div>
        <div class="vr-sc-poem" id="vr-sc-poem"></div>
        <p class="vr-sc-summary" id="vr-sc-summary"></p>
        <div class="vr-sc-metrics" id="vr-sc-metrics"></div>
        <div class="vr-sc-hint">拖拽画面可 360° 自由转身 · 点击发光热点查看历史考据</div>
      </aside>

      <!-- 右侧热点考据详情卡 -->
      <aside id="vr-detail-card" class="vr-detail-card" aria-hidden="true">
        <div class="vr-dc-head">
          <span class="vr-dc-tag" id="vr-dc-tag">01</span>
          <button type="button" class="vr-dc-close" data-vr-act="close-detail">收起 ✕</button>
        </div>
        <div class="vr-dc-sub" id="vr-dc-sub"></div>
        <h3 class="vr-dc-title" id="vr-dc-title"></h3>
        <div class="vr-dc-stat" id="vr-dc-stat"></div>
        <p class="vr-dc-body" id="vr-dc-body"></p>
        <div class="vr-dc-nav">
          <button type="button" class="vr-btn" data-vr-act="next-hotspot">聚焦下一个实景热点 →</button>
        </div>
      </aside>

      <!-- 底部四幕全景切换条 + 方位罗盘 -->
      <footer class="vr-bottombar">
        <div class="vr-scene-strip" role="tablist" aria-label="360度全景切换">${switcherHtml}</div>
        <div class="vr-compass-box">
          <div class="vr-compass-heading" id="vr-compass-text">朝向 000° · 正北</div>
          <div class="vr-compass-tip">鼠标拖拽环视 · 滚轮缩放视角</div>
        </div>
      </footer>
    `;
  }

  _ensureThree() {
    if (this.initialized) return;
    this.initialized = true;

    const wrap = this.root.querySelector('#vr-canvas-wrap');
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.curFov, w / h, 0.5, 1200);
    this.camera.position.set(0, 0, 0.01);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    wrap.appendChild(this.renderer.domElement);

    // 球体内壁全景穹顶：旋转 -90° Y 使贴图横向正中央 (u=0.5) 严格正对初始镜头 (-Z, yaw=0°)
    const geom = new THREE.SphereGeometry(500, 72, 48);
    geom.scale(-1, 1, 1);
    this.sphereMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sphereMesh = new THREE.Mesh(geom, this.sphereMat);
    this.sphereMesh.rotation.y = -Math.PI / 2;
    this.scene.add(this.sphereMesh);

    this.texLoader = new THREE.TextureLoader();

    // 指针拖拽 & 滚轮缩放
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.dragging = true;
      this.autoRotate = false;
      this._syncToggleBtns();
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      dom.setPointerCapture?.(e.pointerId);
      dom.style.cursor = 'grabbing';
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPtrX;
      const dy = e.clientY - this.lastPtrY;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      const scale = this.curFov / 68;
      this.targetYaw -= dx * 0.19 * scale;
      this.targetPitch = Math.max(-36, Math.min(42, this.targetPitch + dy * 0.16 * scale));
    });
    const endDrag = () => {
      this.dragging = false;
      dom.style.cursor = 'grab';
    };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetFov = Math.max(42, Math.min(84, this.targetFov + e.deltaY * 0.035));
      },
      { passive: false }
    );

    window.addEventListener('resize', () => {
      if (!this.initialized || !this.active) return;
      this._resize();
    });
  }

  _resize() {
    const wrap = this.root.querySelector('#vr-canvas-wrap');
    if (!wrap || !this.renderer) return;
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    // 竖屏手机端自动放大垂直视场角避免挤压
    if (w < h && this.targetFov < 74) {
      this.targetFov = 78;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _loadTexture(url, onReady) {
    if (this.textureCache.has(url)) {
      onReady(this.textureCache.get(url));
      return;
    }
    this.texLoader.load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      this.textureCache.set(url, tex);
      onReady(tex);
    });
  }

  loadScene(idx, instant = false) {
    const clamped = Math.max(0, Math.min(PANORAMA_SCENES.length - 1, idx));
    this.sceneIdx = clamped;
    const sc = PANORAMA_SCENES[clamped];
    this.activeHotspotId = null;

    const veil = this.root.querySelector('#vr-fade-veil');
    const apply = () => {
      this._loadTexture(sc.texture, (tex) => {
        this.sphereMat.map = tex;
        this.sphereMat.needsUpdate = true;

        this.targetYaw = sc.initialYaw;
        this.targetPitch = sc.initialPitch;
        if (instant) {
          this.curYaw = sc.initialYaw;
          this.curPitch = sc.initialPitch;
          this.curFov = 74;
          this.targetFov = 74;
        } else {
          // 电影级推镜入场：广角缓推至宏阔视野
          this.curFov = 86;
          this.targetFov = 74;
          this.curYaw = sc.initialYaw - 12;
          this.curPitch = sc.initialPitch + 4;
        }

        this._renderSceneInfo(sc);
        this._rebuildHotspots(sc);
        this._closeDetailCard();
        // 默认打开第一个热点或保持视野开阔（保持开阔让用户一眼看到全景震撼画面）
        if (veil) veil.classList.remove('active');
      });
    };

    // 切镜切换按钮高亮
    this.root.querySelectorAll('.vr-scene-pill').forEach((btn, i) => {
      btn.classList.toggle('active', i === clamped);
    });

    if (instant || !veil) {
      apply();
    } else {
      veil.classList.add('active');
      setTimeout(apply, 220);
    }
  }

  _renderSceneInfo(sc) {
    this.root.querySelector('#vr-sc-loc').textContent = `${sc.num} · ${sc.date} · ${sc.location}`;
    this.root.querySelector('#vr-sc-title').textContent = sc.name;
    this.root.querySelector('#vr-sc-poem-title').textContent = `「${sc.poemTitle}」`;
    this.root.querySelector('#vr-sc-poem').innerHTML = sc.poemLines.map((l) => `<div>${l}</div>`).join('');
    this.root.querySelector('#vr-sc-summary').textContent = sc.summary;
    this.root.querySelector('#vr-sc-metrics').innerHTML = sc.metrics
      .map((m) => `<div class="vr-metric"><span>${m.k}</span><strong>${m.v}</strong></div>`)
      .join('');
  }

  _rebuildHotspots(sc) {
    const layer = this.root.querySelector('#vr-hotspot-layer');
    layer.innerHTML = '';
    this.hotspotNodes = sc.hotspots.map((hs) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vr-hotspot';
      btn.dataset.hsId = hs.id;
      btn.innerHTML = `
        <span class="vr-hs-ring"></span>
        <span class="vr-hs-core">${hs.tag}</span>
        <span class="vr-hs-label">
          <strong>${hs.label}</strong>
          <small>${hs.sub}</small>
        </span>
      `;
      btn.addEventListener('pointerenter', () => {
        this.hoveringHotspot = true;
      });
      btn.addEventListener('pointerleave', () => {
        this.hoveringHotspot = false;
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.focusHotspot(hs.id);
      });
      layer.appendChild(btn);
      return {
        hs,
        el: btn,
        worldPos: yawPitchToVec3(hs.yaw, hs.pitch, 420),
      };
    });
  }

  focusHotspot(hsId) {
    const sc = PANORAMA_SCENES[this.sceneIdx];
    const hs = sc.hotspots.find((h) => h.id === hsId);
    if (!hs) return;

    this.activeHotspotId = hs.id;
    this.autoRotate = false;
    this._syncToggleBtns();

    // 平滑转头朝向该热点（略微留出右侧详情卡空间）
    const animState = { yaw: this.targetYaw, pitch: this.targetPitch, fov: this.targetFov };
    // 处理 360° 最短角路径
    let deltaYaw = ((hs.yaw - this.targetYaw + 540) % 360) - 180;
    const destYaw = this.targetYaw + deltaYaw;
    gsap.killTweensOf(this);
    gsap.to(animState, {
      yaw: destYaw,
      pitch: hs.pitch,
      fov: 56,
      duration: 0.95,
      ease: 'power2.out',
      onUpdate: () => {
        this.targetYaw = animState.yaw;
        this.targetPitch = animState.pitch;
        this.targetFov = animState.fov;
      },
    });

    this.hotspotNodes.forEach((n) => n.el.classList.toggle('active', n.hs.id === hs.id));

    const card = this.root.querySelector('#vr-detail-card');
    this.root.querySelector('#vr-dc-tag').textContent = `实景考据 · ${hs.tag}`;
    this.root.querySelector('#vr-dc-sub').textContent = hs.sub;
    this.root.querySelector('#vr-dc-title').textContent = hs.title;
    this.root.querySelector('#vr-dc-stat').textContent = hs.stat;
    this.root.querySelector('#vr-dc-body').textContent = hs.detail;
    card.classList.add('open');
    card.setAttribute('aria-hidden', 'false');
  }

  _closeDetailCard() {
    this.activeHotspotId = null;
    this.hotspotNodes.forEach((n) => n.el.classList.remove('active'));
    const card = this.root.querySelector('#vr-detail-card');
    if (card) {
      card.classList.remove('open');
      card.setAttribute('aria-hidden', 'true');
    }
  }

  _syncToggleBtns() {
    this.root.querySelector('#vr-btn-auto')?.classList.toggle('active', this.autoRotate);
    this.root.querySelector('#vr-btn-hotspots')?.classList.toggle('active', this.showHotspots);
    this.root.querySelector('#vr-btn-story')?.classList.toggle('active', this.showStoryPanel);
    this.root.querySelector('#vr-story-card')?.classList.toggle('collapsed', !this.showStoryPanel);
    this.root.querySelector('#vr-hotspot-layer')?.classList.toggle('hidden', !this.showHotspots);
  }

  _bindUiEvents() {
    this.root.addEventListener('click', (e) => {
      const sceneBtn = e.target.closest('[data-vr-scene]');
      if (sceneBtn) {
        this.loadScene(Number(sceneBtn.dataset.vrScene), false);
        return;
      }

      const actBtn = e.target.closest('[data-vr-act]');
      if (!actBtn) return;
      const act = actBtn.dataset.vrAct;
      if (act === 'back') this.onBackToExhibition?.();
      else if (act === 'cinema') this.onLaunchCinema?.();
      else if (act === 'sandbox') this.onOpenSandbox?.();
      else if (act === 'quiz') this.onOpenQuiz?.();
      else if (act === 'toggle-auto') {
        this.autoRotate = !this.autoRotate;
        this._syncToggleBtns();
      } else if (act === 'toggle-hotspots') {
        this.showHotspots = !this.showHotspots;
        this._syncToggleBtns();
      } else if (act === 'toggle-story') {
        this.showStoryPanel = !this.showStoryPanel;
        this._syncToggleBtns();
      } else if (act === 'close-detail') {
        this._closeDetailCard();
      } else if (act === 'next-hotspot') {
        const sc = PANORAMA_SCENES[this.sceneIdx];
        const curI = sc.hotspots.findIndex((h) => h.id === this.activeHotspotId);
        const nextHs = sc.hotspots[(curI + 1) % sc.hotspots.length];
        if (nextHs) this.focusHotspot(nextHs.id);
      } else if (act === 'fullscreen') {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
        else document.exitFullscreen?.().catch(() => {});
      }
    });
  }

  _updateHotspotsProjection() {
    if (!this.showHotspots || !this.hotspotNodes.length) return;
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);

    for (const item of this.hotspotNodes) {
      const toPt = item.worldPos.clone().normalize();
      const facing = camDir.dot(toPt);
      if (facing <= 0.12) {
        item.el.style.opacity = '0';
        item.el.style.pointerEvents = 'none';
        continue;
      }
      const proj = item.worldPos.clone().project(this.camera);
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;
      const inBounds = sx > 40 && sx < w - 40 && sy > 66 && sy < h - 98;
      item.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      item.el.style.opacity = inBounds ? '1' : '0';
      item.el.style.pointerEvents = inBounds ? 'auto' : 'none';
    }
  }

  _tick = () => {
    if (!this.active) return;
    this.rafId = requestAnimationFrame(this._tick);

    if (this.autoRotate && !this.dragging && !this.hoveringHotspot) {
      this.targetYaw += 0.042;
    }

    // 丝滑阻尼插值
    this.curYaw += (this.targetYaw - this.curYaw) * 0.09;
    this.curPitch += (this.targetPitch - this.curPitch) * 0.09;
    this.curFov += (this.targetFov - this.curFov) * 0.1;

    if (Math.abs(this.camera.fov - this.curFov) > 0.02) {
      this.camera.fov = this.curFov;
      this.camera.updateProjectionMatrix();
    }

    const lookPt = yawPitchToVec3(this.curYaw, this.curPitch, 100);
    this.camera.lookAt(lookPt);
    this.renderer.render(this.scene, this.camera);
    this._updateHotspotsProjection();

    const compassEl = this.root.querySelector('#vr-compass-text');
    if (compassEl) {
      compassEl.textContent = formatHeading(this.curYaw);
    }
  };

  show(startSceneIdx = 0, instant = false) {
    this.active = true;
    this.root.classList.add('active');
    this.root.setAttribute('aria-hidden', 'false');
    this._ensureThree();
    this._resize();
    this.loadScene(startSceneIdx, instant);
    this._syncToggleBtns();
    cancelAnimationFrame(this.rafId);
    this._tick();
  }

  hide() {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
