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
    this.clock = new THREE.Clock();
    this.atmosPoints = null;
    this.atmosUniforms = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#FF9E42') },
      uColorB: { value: new THREE.Color('#FF5A2C') },
      uDrift: { value: new THREE.Vector3(0.4, 2.2, 0.2) },
      uSize: { value: 9.0 },
      uOpacity: { value: 0.72 },
    };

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

    // 球体内壁全景穹顶：采用 GLSL 对比度自适应锐化 (CAS) Shader + 4K 4:4:4 贴图，近看铁索/雪脊/古建筑清晰锐利
    const geom = new THREE.SphereGeometry(500, 96, 64);
    geom.scale(-1, 1, 1);
    this.sphereUniforms = {
      uMap: { value: null },
      uTexel: { value: new THREE.Vector2(1 / 3840, 1 / 1920) },
      uSharpness: { value: 0.58 },
    };
    this.sphereMat = new THREE.ShaderMaterial({
      uniforms: this.sphereUniforms,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec2 uTexel;
        uniform float uSharpness;
        varying vec2 vUv;

        void main() {
          vec3 c = texture2D(uMap, vUv).rgb;
          vec3 n = texture2D(uMap, vUv + vec2(0.0, uTexel.y)).rgb;
          vec3 s = texture2D(uMap, vUv - vec2(0.0, uTexel.y)).rgb;
          vec3 e = texture2D(uMap, vUv + vec2(uTexel.x, 0.0)).rgb;
          vec3 w = texture2D(uMap, vUv - vec2(uTexel.x, 0.0)).rgb;

          // AMD FidelityFX CAS 风格对比度自适应锐化（提锐不泛白边）
          vec3 minC = min(c, min(min(n, s), min(e, w)));
          vec3 maxC = max(c, max(max(n, s), max(e, w)));
          vec3 amp = clamp(min(minC, 1.0 - maxC) / max(maxC, vec3(0.0001)), 0.0, 1.0);
          amp = sqrt(amp);
          vec3 weight = amp * (-0.22 * uSharpness);
          vec3 sharp = (c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight);
          sharp = clamp(sharp, 0.0, 1.0);
          gl_FragColor = vec4(sharp, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.sphereMesh = new THREE.Mesh(geom, this.sphereMat);
    this.sphereMesh.rotation.y = -Math.PI / 2;
    this.scene.add(this.sphereMesh);

    this._buildAtmosphereLayer();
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

  /** 构建 360° 球内真 3D 景深微粒氛围层（火星 / 飞雪 / 寒雾 / 晨光微尘，随 360° 转身呈现真实空间视差） */
  _buildAtmosphereLayer() {
    const count = 220;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 38 + Math.random() * 145;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 140;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;
      seeds[i * 3] = Math.random();
      seeds[i * 3 + 1] = 0.5 + Math.random() * 1.1;
      seeds[i * 3 + 2] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    const mat = new THREE.ShaderMaterial({
      uniforms: this.atmosUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform vec3 uDrift;
        uniform float uSize;
        varying float vMix;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          float t = uTime * (0.65 + aSeed.y * 0.55);
          p.x += sin(t * 0.9 + aSeed.z) * 5.5 + uDrift.x * t * 3.0;
          p.y += uDrift.y * t * 4.5 + cos(t * 0.7 + aSeed.z) * 2.5;
          p.z += cos(t * 0.8 + aSeed.z) * 5.5 + uDrift.z * t * 3.0;
          // 空间循环包裹，保持始终环绕在观者四周
          p.x = mod(p.x + 160.0, 320.0) - 160.0;
          p.y = mod(p.y + 80.0, 160.0) - 80.0;
          p.z = mod(p.z + 160.0, 320.0) - 160.0;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          float dist = max(18.0, -mvPosition.z);
          gl_PointSize = clamp(uSize * (120.0 / dist) * (0.55 + aSeed.x * 0.85), 1.8, 16.0);
          gl_Position = projectionMatrix * mvPosition;
          vMix = aSeed.x;
          vAlpha = (0.45 + 0.55 * sin(uTime * 1.8 + aSeed.z * 3.0)) * smoothstep(220.0, 45.0, dist);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uOpacity;
        varying float vMix;
        varying float vAlpha;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 1.85);
          vec3 col = mix(uColorA, uColorB, vMix);
          gl_FragColor = vec4(col, soft * vAlpha * uOpacity);
        }
      `,
    });

    this.atmosPoints = new THREE.Points(geo, mat);
    this.scene.add(this.atmosPoints);
  }

  _applySceneAtmosphere(sceneId) {
    if (sceneId === 'luding') {
      this.atmosUniforms.uColorA.value.set('#FFB156');
      this.atmosUniforms.uColorB.value.set('#FF5E2B');
      this.atmosUniforms.uDrift.value.set(0.35, 1.85, 0.2);
      this.atmosUniforms.uSize.value = 7.5;
      this.atmosUniforms.uOpacity.value = 0.72;
    } else if (sceneId === 'jiajin') {
      this.atmosUniforms.uColorA.value.set('#F4FAFF');
      this.atmosUniforms.uColorB.value.set('#BFD8F2');
      this.atmosUniforms.uDrift.value.set(2.4, -1.65, 0.9);
      this.atmosUniforms.uSize.value = 8.2;
      this.atmosUniforms.uOpacity.value = 0.62;
    } else if (sceneId === 'songpan') {
      this.atmosUniforms.uColorA.value.set('#A5C0D8');
      this.atmosUniforms.uColorB.value.set('#F2B266');
      this.atmosUniforms.uDrift.value.set(0.75, 0.35, 0.4);
      this.atmosUniforms.uSize.value = 6.2;
      this.atmosUniforms.uOpacity.value = 0.45;
    } else {
      this.atmosUniforms.uColorA.value.set('#FFE7A8');
      this.atmosUniforms.uColorB.value.set('#F4B860');
      this.atmosUniforms.uDrift.value.set(0.5, 0.45, -0.2);
      this.atmosUniforms.uSize.value = 7.0;
      this.atmosUniforms.uOpacity.value = 0.56;
    }
  }

  _loadTexture(url, onReady) {
    if (this.textureCache.has(url)) {
      onReady(this.textureCache.get(url));
      return;
    }
    const maxAniso = this.renderer?.capabilities?.getMaxAnisotropy?.() || 8;
    this.texLoader.load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(16, maxAniso);
      tex.generateMipmaps = true;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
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
        this.sphereUniforms.uMap.value = tex;
        if (tex.image?.width && tex.image?.height) {
          this.sphereUniforms.uTexel.value.set(1 / tex.image.width, 1 / tex.image.height);
        }
        this._applySceneAtmosphere(sc.id);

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
    this.atmosUniforms.uTime.value = this.clock.getElapsedTime();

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
