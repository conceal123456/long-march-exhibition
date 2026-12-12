import { EXHIBITION_SECTIONS } from '../data/exhibitionData.js';
import {createDome} from './PanoramaDome.js';
import {ValleySound} from './ValleySound.js';
import * as THREE from 'three';
import gsap from 'gsap';
import { PANORAMA_SCENES } from '../data/panoramaData.js';

// Angles are relative to the artwork, not surveyed geographic bearings.
function formatHeading(lonDeg) {
  return String(((Math.round(lonDeg)%360)+360)%360).padStart(3,'0')+'°';
}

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
    this.autoRotate = false;
    this.ambience = new ValleySound();
    this.discovered = new Set();
    this.showHotspots = true;
    this.showStoryPanel = false;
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

      <header class="scene-bar">
        <button data-vr-act="back">←　返回展馆</button><b>四境漫游　/　360°</b>
        <nav>
          <button data-vr-act="sound" aria-pressed="false">环境声</button>
          <button data-vr-act="turn">转身</button>
          <button data-vr-act="clean">净览</button>
          <button data-vr-act="more" aria-expanded="false">更多 ▾</button>
          <div class="vr-more">
          <button data-vr-act="toggle-auto" id="vr-btn-auto">自动环视</button>
          <button data-vr-act="toggle-hotspots" id="vr-btn-hotspots">地标</button>
          <button data-vr-act="toggle-story" id="vr-btn-story">史料</button>
          <button data-vr-act="sandbox">3D 沙盘</button>
          <button data-vr-act="cinema">纪录片</button>
          <button data-vr-act="fullscreen">全屏</button>
          </div>
        </nav>
      </header>
      <div class="panorama-caption scene-caption"></div>
      <button class="restore-hud" data-vr-act="clean">显示界面</button>
      <button class="discover" data-vr-act="discover"></button>
      <aside class="bearing">
        <div class="dial"><span>前</span></div>
        <span id="vr-compass-text"></span>
      </aside>
      <aside id="vr-story-card" class="vr-story-card collapsed">
        <button class="panel-close" aria-label="关闭" data-vr-act="toggle-story">×</button>
        <div class="vr-sc-kicker" id="vr-sc-loc"></div>
        <h2 class="vr-sc-title" id="vr-sc-title"></h2>
        <div class="vr-sc-rule"></div>
        <div class="vr-sc-poem-title" id="vr-sc-poem-title"></div>
        <div class="vr-sc-poem" id="vr-sc-poem"></div>
        <p class="vr-sc-summary" id="vr-sc-summary"></p>
        <div class="vr-sc-metrics" id="vr-sc-metrics"></div>
        <div class="vr-sc-hint">拖拽画面可 360° 自由转身 · 点击地标查看故事 · 场景为艺术复原</div>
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
        <button class="vr-object" data-vr-act="object" hidden></button>
        <div class="vr-dc-nav">
          <button type="button" class="vr-btn" data-vr-act="next-hotspot">下一个地标 →</button>
        </div>
      </aside>

      <!-- 底部四幕全景切换条 + 方位罗盘 -->
      <footer class="pano-rail">
        <button class="tour" data-vr-act="tour">▶　四境连播</button>
        <div class="pano-scenes">${switcherHtml}</div>
        <div class="pano-zoom">
          <button data-vr-act="out" aria-label="拉远">−</button>
          <button data-vr-act="reset">复位</button>
          <button data-vr-act="in" aria-label="拉近">＋</button>
        </div>
      </footer>
      <div class="tour-meter"></div>
      <dialog class="object-view">
        <button data-vr-act="dismiss">×　返回全景</button>
        <img alt=""/>
        <h3></h3><p></p>
      </dialog>
    `;
  }

  _stopTour() {
    this.touring = false;
    this.root.classList.remove('touring');
    this.root.querySelector('.tour').textContent = '▶　四境连播';
  }

  _startTour() {
    this.touring = true;
    this.autoRotate = false;
    this.showStoryPanel = false;
    this.root.classList.add('touring');
    this.root.querySelector('.tour').textContent = 'Ⅱ　停止连播';
    this._syncToggleBtns();
    this.loadScene(0);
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

    this.sphereMesh=createDome(this.atmosUniforms.uTime);
    this.sphereUniforms=this.sphereMesh.material.uniforms;
    this.scene.add(this.sphereMesh);
    this._buildAtmosphereLayer();
    this.texLoader = new THREE.TextureLoader();

    // 指针拖拽 & 滚轮缩放
    const dom = this.renderer.domElement;
    const touches=new Map();
    const pinch=()=> {
      const [a,b]=touches.values();
      return Math.hypot(a.x-b.x,a.y-b.y);
    };
    dom.addEventListener('pointerdown',e=>{
      if(e.button!==0 || this.loading)return;
      this._stopTour();
      this.cameraTween?.kill();
      this.dragging=true;
      this.autoRotate=false;
      this._syncToggleBtns();
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      dom.setPointerCapture(e.pointerId);
      dom.style.cursor='grabbing';
    });
    dom.addEventListener('pointermove',e=>{
      const old=touches.get(e.pointerId);
      if(!old||!this.dragging)return;
      const d=touches.size===2?pinch():0;
      touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(d>0) {
        this.targetFov=THREE.MathUtils.clamp(this.targetFov*d/Math.max(1,pinch()),42,88);
      } else if(touches.size===1) {
        const scale=this.curFov/dom.clientHeight*1.22;
        this.targetYaw-=(e.clientX-old.x)*scale;
        this.targetPitch=THREE.MathUtils.clamp(this.targetPitch+(e.clientY-old.y)*scale,-38,40);
      }
    });
    const end=e=>{
      touches.delete(e.pointerId);
      this.dragging=touches.size>0;
      if(!this.dragging)dom.style.cursor='grab';
    };
    dom.addEventListener('lostpointercapture',end);
    dom.addEventListener('pointercancel',end);
    dom.addEventListener('pointerup',end);
    dom.addEventListener('wheel',e=>{
      e.preventDefault();
      this._stopTour();
      this.cameraTween?.kill();
      this.targetFov=THREE.MathUtils.clamp(this.targetFov+e.deltaY*.035,42,88);
    },{passive:false});
    dom.addEventListener('dblclick',()=>this.root.classList.toggle('clean'));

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
    const count = 590;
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

  _loadTexture(url) {
    if (this.textureCache.has(url)) {
      return this.textureCache.get(url);
    }
    const maxAniso = this.renderer?.capabilities?.getMaxAnisotropy?.() || 8;
    return this.texLoader.loadAsync(url).then(tex=>{
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(16, maxAniso);
      tex.generateMipmaps = true;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      this.textureCache.set(url, tex);
      return tex;
    });
  }

  loadScene(idx, instant = false) {
    const clamped = Math.max(0, Math.min(PANORAMA_SCENES.length - 1, idx));
    this.sceneIdx = clamped;
    this.showStoryPanel=false;
    this._syncToggleBtns();
    const sc = PANORAMA_SCENES[clamped];
    this.cameraTween?.kill();
    const ticket = this.ticket = (this.ticket || 0)+1;
    this._closeDetailCard();
    this.hoveringHotspot = false;
    this.shotTime = 0;
    this.loading = true;
    const veil = this.root.querySelector('#vr-fade-veil');
    const apply = () => {
      Promise.all([sc.texture,sc.reverse].map(url=>this._loadTexture(url))).then(([tex,back])=>{
        if (!this.active || ticket !== this.ticket) return;
        this.loading = false;
        this.sphereUniforms.uMap.value = tex;
        this.sphereUniforms.uBack.value = back;
        this.sphereUniforms.uScene.value=clamped;
        this._applySceneAtmosphere(sc.id);

        this.targetYaw = sc.initialYaw;
        this.targetPitch = sc.initialPitch;
        const fov=this.camera.aspect<1?79:65;
        if (instant) {
          this.curYaw = sc.initialYaw;
          this.curPitch = sc.initialPitch;
          this.curFov = fov;
          this.targetFov = fov;
        } else {
          // 电影级推镜入场：广角缓推至宏阔视野
          this.curFov = fov+8;
          this.targetFov = fov;
          this.curYaw = sc.initialYaw - 12;
          this.curPitch = sc.initialPitch + 4;
        }

        this._renderSceneInfo(sc);
        this._rebuildHotspots(sc);
        this._updateDiscovery();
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
    const panel = this.root.querySelector('.panorama-caption');
    panel.innerHTML = `<small>第${sc.num}境　 ───　 ${sc.date}</small><h2>${sc.name}</h2>
      <p>${sc.location}　·　${sc.altitude}</p>`;
    panel.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:850});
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

    this._stopTour();
    this.showStoryPanel = false;
    this.activeHotspotId = hs.id;
    this.discovered.add(hs.id);
    this._updateDiscovery();
    this.autoRotate = false;
    this._syncToggleBtns();

    // 平滑转头朝向该热点（略微留出右侧详情卡空间）
    const animState = { yaw: this.targetYaw, pitch: this.targetPitch, fov: this.targetFov };
    // 处理 360° 最短角路径
    let deltaYaw = (((hs.yaw - this.targetYaw + 180) % 360 + 360) % 360) - 180;
    const destYaw = this.targetYaw + deltaYaw;
    this.cameraTween?.kill();
    this.cameraTween = gsap.to(animState, {
      yaw: destYaw+(this.camera.aspect>1.15?12:0),
      pitch: hs.pitch,
      fov: this.camera.aspect>1.15?54:70,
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
    this.root.querySelector('#vr-dc-tag').textContent = `场景故事 · ${hs.tag}`;
    this.root.querySelector('#vr-dc-sub').textContent = hs.sub;
    this.root.querySelector('#vr-dc-title').textContent = hs.title;
    this.root.querySelector('#vr-dc-stat').textContent = hs.stat;
    this.root.querySelector('#vr-dc-body').textContent = hs.detail;
    const object=this.root.querySelector('.vr-object');
    const related={sp_shoes:'cloth-03',jj_tracks:'cloth-01',jj_line:'cloth-02',sp_fire:'food-02',sp_bog:'food-03',ld_chains:'weapon-03'};
    this.related=EXHIBITION_SECTIONS.flatMap(section=>section.items).find(item=>item.id===related[hs.id]);
    object.hidden=!this.related;
    if(this.related)object.innerHTML=`<img src="${this.related.image}" alt=""><span>对照馆藏　↗<br>${this.related.name}</span>`;
    card.scrollTop=0;
    card.classList.add('open');
    card.setAttribute('aria-hidden', 'false');
  }

  _updateDiscovery(){
    const points=PANORAMA_SCENES[this.sceneIdx].hotspots;
    const count=points.filter(h=>this.discovered.has(h.id)).length;
    this.root.querySelector('.discover').textContent=(count===points.length?'重访地标':'发现地标')+'　'+count+' / '+points.length+'　→';
    this.hotspotNodes.forEach(n=>n.el.classList.toggle('visited',this.discovered.has(n.hs.id)));
  }

  _turn(){
    this._stopTour();
    this._closeDetailCard();
    this.autoRotate=false;
    this.showStoryPanel=false;
    this._syncToggleBtns();
    this.cameraTween?.kill();
    const sc=PANORAMA_SCENES[this.sceneIdx];
    const facing=Math.round((this.targetYaw-sc.initialYaw)/180);
    const behind=facing%2===0;
    const yaw=(facing+1)*180+(behind?0:sc.initialYaw);
    this.cameraTween=gsap.to(this,{
      targetYaw:yaw,targetPitch:behind?(sc.id==='songpan'?-9:0):sc.initialPitch,
      targetFov:this.camera.aspect<1?79:65,ease:'power2.inOut',duration:1.35
    });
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
    window.addEventListener('keydown', e => {
      if (!this.active||this.root.querySelector('.object-view').open) return;
      if (e.key === 'Escape') {
        if (this.root.classList.contains('clean'))this.root.classList.remove('clean');
        else if (this.activeHotspotId) this._closeDetailCard();
        else if (this.showStoryPanel) { this.showStoryPanel = false; this._syncToggleBtns(); }
        else if (this.touring) this._stopTour();
        else this.onBackToExhibition();
      }
      if (['ArrowLeft','ArrowRight','PageDown','PageUp'].includes(e.key)) {
        e.preventDefault();
        this._stopTour();
        this.loadScene((this.sceneIdx+(['ArrowLeft','PageUp'].includes(e.key)?3:1))%4);
      }
    });
    this.root.addEventListener('click', (e) => {
      const more=this.root.querySelector('[data-vr-act=more]');
      const open=e.target.closest('[data-vr-act=more]')&&more.getAttribute('aria-expanded')!=='true';
      more.setAttribute('aria-expanded',String(Boolean(open)));
      if(open)return;
      const sceneBtn = e.target.closest('[data-vr-scene]');
      if (sceneBtn) {
        this._stopTour();
        this.loadScene(Number(sceneBtn.dataset.vrScene), false);
        return;
      }

      const actBtn = e.target.closest('[data-vr-act]');
      if (!actBtn) return;
      const act = actBtn.dataset.vrAct;
      if(act==='object'&&this.related){
        const dialog=this.root.querySelector('.object-view');
        dialog.querySelector('img').src=this.related.image;
        dialog.querySelector('h3').textContent=this.related.name;
        dialog.querySelector('p').textContent=this.related.source;
        dialog.showModal();
        return;
      }
      if(act==='dismiss')return this.root.querySelector('.object-view').close();
      if(act==='turn')return this._turn();
      if(act==='clean')return this.root.classList.toggle('clean');
      if(act==='sound'){
        if(this.ambience.playing)this.ambience.stop(); else this.ambience.start();
        actBtn.classList.toggle('active',this.ambience.playing);
        actBtn.setAttribute('aria-pressed',String(this.ambience.playing));
        return;
      }
      if(act==='discover'){
        if(this.loading)return;
        const points=PANORAMA_SCENES[this.sceneIdx].hotspots;
        this.showHotspots=true;
        this.focusHotspot((points.find(h=>!this.discovered.has(h.id))||points[0]).id);
        return;
      }
      if (act === 'tour') return this.touring ? this._stopTour() : this._startTour();
      if (act !== 'fullscreen') this._stopTour();
      if(['in','out','toggle-auto'].includes(act))this.cameraTween?.kill();
      if (act === 'reset') this.loadScene(this.sceneIdx);
      else if (act === 'in' || act === 'out') this.targetFov = THREE.MathUtils.clamp(this.targetFov+(act==='in'?-8:8),42,90);
      else if (act === 'back') this.onBackToExhibition?.();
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
        this._closeDetailCard();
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
    if (this.touring || !this.showHotspots || !this.hotspotNodes.length) return;
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);

    for (const item of this.hotspotNodes) {
      const toPt = item.worldPos.clone().normalize();
      const facing = camDir.dot(toPt);
      if (facing <= 0.12) {
        item.el.tabIndex=-1;
        item.el.style.opacity = '0';
        item.el.style.pointerEvents = 'none';
        continue;
      }
      const proj = item.worldPos.clone().project(this.camera);
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;
      const inBounds=sx>26&&sx<w-26&&sy>86&&sy<h*.78&&
        !(sx<w*(w<760?.8:.34)&&sy>h*.57)&&!(sx>w-160&&sy<h*.35)
        &&!(w>780&&sx>w-245&&sy>h*.7);
      item.el.classList.toggle('flip',sx>w-275);
      item.el.tabIndex = inBounds && !this.touring ? 0 : -1;
      item.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      item.el.style.opacity = inBounds ? '1' : '0';
      item.el.style.pointerEvents = inBounds ? 'auto' : 'none';
    }
  }

  _tick = () => {
    if (!this.active) return;
    this.rafId = requestAnimationFrame(this._tick);
    const dt = Math.min(.08,this.clock.getDelta());
    this.atmosUniforms.uTime.value = this.clock.elapsedTime;
    this.ambience.update(this.sceneIdx,this.curYaw);
    if (this.touring && !this.loading) {
      this.shotTime += dt;
      const u = Math.min(1,this.shotTime/12);
      const sc = PANORAMA_SCENES[this.sceneIdx];
      this.targetYaw = sc.initialYaw + (u-.5)*42;
      this.targetPitch = sc.initialPitch+4*Math.cos(u*Math.PI);
      this.targetFov = 82-19*u;
      this.root.style.setProperty('--tour', (this.sceneIdx+u)/4);
      if(u>=1) {
        if(this.sceneIdx===3) this._stopTour();
        else this.loadScene(this.sceneIdx+1);
      }
    }
    this.root.querySelector('.dial').style.rotate = -this.curYaw+'deg';

    if (this.autoRotate && !this.dragging && !this.hoveringHotspot) {
      this.targetYaw += dt * 3.5;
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
    this.autoRotate=false;
    this.active = true;
    this.showStoryPanel = false;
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
    this.ambience.stop();
    const toggle=this.root.querySelector('[data-vr-act=sound]');
    toggle.classList.remove('active');
    toggle.setAttribute('aria-pressed','false');
    this.root.classList.remove('clean');
    this.root.querySelector('[data-vr-act=more]').setAttribute('aria-expanded','false');
    this._stopTour();
    this.cameraTween?.kill();
    cancelAnimationFrame(this.rafId);
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden', 'true');
  }
}
