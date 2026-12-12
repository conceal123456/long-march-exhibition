import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { RealDemSandtable } from '../three/RealDemSandtable.js';

/** 3D 空间真实番号军标配置（经智能防碰撞算法避让标题与右侧剧场卡片后由黄铜折线引出） */
const CALLOUT_PRESETS = {
  yudu: [
    { lon: 116.03, lat: 25.89, label: '瑞金红都', sub: '1934.10.10 出发', side: 'gold', ox: 34, oy: -28 },
    { lon: 115.41, lat: 25.95, label: '于都河渡口', sub: '8.6 万将士夜渡', side: 'red', ox: -36, oy: -38 },
    { lon: 114.18, lat: 25.45, label: '第一道封锁线', sub: '赣南碉堡群', side: 'blue', ox: -54, oy: 30 },
    { lon: 115.32, lat: 26.82, label: '国民党北路围堵', sub: '50 万+ 重兵压迫', side: 'blue', ox: 26, oy: -24 },
  ],
  xiangjiang: [
    { lon: 110.52, lat: 26.06, label: '红一军团', sub: '西岸强突', side: 'red', ox: -56, oy: -30 },
    { lon: 110.72, lat: 25.56, label: '红三军团', sub: '光华铺阻击', side: 'red', ox: -62, oy: 24 },
    { lon: 111.55, lat: 25.58, label: '红五军团 34 师', sub: '绝命后卫', side: 'red', ox: 26, oy: 34 },
    { lon: 111.42, lat: 26.82, label: '湘军 · 何键部', sub: '北路南压', side: 'blue', ox: 28, oy: -30 },
    { lon: 111.12, lat: 24.78, label: '桂军 · 白崇禧部', sub: '南路北堵', side: 'blue', ox: -64, oy: 32 },
    { lon: 112.48, lat: 25.74, label: '中央军 · 薛岳部', sub: '东路尾追', side: 'blue', ox: 24, oy: -24 },
  ],
  chishui: [
    { lon: 105.92, lat: 28.58, label: '一渡 · 土城', sub: '1935.01.29', side: 'gold', ox: -56, oy: -34 },
    { lon: 106.16, lat: 28.20, label: '二渡 · 太平渡', sub: '1935.02.18', side: 'gold', ox: 28, oy: -28 },
    { lon: 105.66, lat: 27.70, label: '三渡 · 茅台', sub: '1935.03.16', side: 'gold', ox: -62, oy: 26 },
    { lon: 106.34, lat: 27.86, label: '四渡 · 二郎滩', sub: '1935.03.21', side: 'gold', ox: 28, oy: 32 },
    { lon: 105.05, lat: 28.02, label: '中央红军 · 约 3 万', sub: '机动穿插', side: 'red', ox: -70, oy: -8 },
    { lon: 107.65, lat: 27.95, label: '国民党重兵 · 40 万', sub: '合围扑空', side: 'blue', ox: 22, oy: -18 },
  ],
  luding: [
    { lon: 102.23, lat: 29.91, label: '大渡河 · 泸定桥', sub: '1935.05.29', side: 'red', ox: 28, oy: -28 },
    { lon: 102.28, lat: 29.27, label: '安顺场渡口', sub: '一昼夜急行 240 里起点', side: 'gold', ox: 28, oy: 24 },
  ],
  jiajin: [
    { lon: 102.74, lat: 30.86, label: '夹金山垭口', sub: '海拔 4,114 米', side: 'red', ox: 28, oy: 18 },
    { lon: 102.96, lat: 33.58, label: '松潘草地', sub: '海拔 3,550 米', side: 'gold', ox: 28, oy: -24 },
  ],
  huining: [
    { lon: 105.05, lat: 35.69, label: '甘肃会宁 · 将台堡', sub: '1936.10 三军会师', side: 'gold', ox: 34, oy: -34 },
    { lon: 107.45, lat: 36.68, label: '红一方面军', sub: '陕北西进迎接', side: 'red', ox: 28, oy: -24 },
    { lon: 102.35, lat: 33.42, label: '红二方面军', sub: '经川西甘南北上', side: 'red', ox: -54, oy: 26 },
    { lon: 103.65, lat: 34.12, label: '红四方面军', sub: '过草地北上会宁', side: 'gold', ox: -54, oy: -22 },
  ],
  overview: [
    { lon: 116.03, lat: 25.89, label: '瑞金出发', sub: '1934.10', side: 'gold', ox: 22, oy: 18 },
    { lon: 110.95, lat: 25.78, label: '血战湘江', sub: '1934.11', side: 'red', ox: 18, oy: 28 },
    { lon: 106.92, lat: 27.69, label: '遵义 · 四渡赤水', sub: '1935.01–03', side: 'red', ox: 22, oy: -24 },
    { lon: 102.74, lat: 30.86, label: '泸定桥 · 夹金山', sub: '1935.05–06', side: 'red', ox: -72, oy: -12 },
    { lon: 105.05, lat: 35.69, label: '甘肃会宁会师', sub: '1936.10', side: 'gold', ox: 24, oy: -22 },
  ],
};

/**
 * L1 WebGL 3D 博物馆青铜岩雕战史舞台导演
 * - 离线 PMREMGenerator + RoomEnvironment 暗调摄影棚反射（仅作用于黄铜、水系、立体兵棋）
 * - 三点电影布光 + 战区追踪暖金色 SpotLight + FogExp2 纵深暗雾
 * - 切入 L2 实景油画时严格 opacity: 0 并暂停 3D 渲染叠加，杜绝任何穿帮
 * - 内置屏幕空间智能防碰撞标注避让算法
 */
export class CinemaStage {
  constructor(container, calloutLayerEl) {
    this.container = container;
    this.calloutLayer = calloutLayerEl;
    this.clock = new THREE.Clock();
    this.mode = 'intro'; // 'intro' | 'terrain' | 'painting'
    this.userDragging = false;
    this.activeCallouts = [];
    this.hasRightPanel = false;
    this.l1RenderActive = true;
    this.autoOrbitEnabled = true;
    this.calloutsVisible = true;

    this._initRenderer();
    this._initStudioLighting();
    this._initModules();
    this._bindEvents();
    this._startLoop();
  }

  _initRenderer() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x17212b);
    this.scene.fog = new THREE.FogExp2(0x17212b, 0.0017);

    this.camera = new THREE.PerspectiveCamera(37, w / h, 0.3, 640);
    this.camera.position.set(36, 92, 168);

    // 纯抗锯齿电影级渲染器（关闭泛滥 Bloom，采用 ACES Filmic 色调映射保证博物馆石雕与金属质感）
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.container.appendChild(this.renderer.domElement);

    // 离线暗调摄影棚环境反射（仅点亮黄铜底座、凹陷金属水系与倒角兵棋，山体 envMapIntensity=0.04 纯哑光）
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.44;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    // 严格限制最低俯角，防止自由探索穿模至沙盘玄武岩底面以下
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minPolarAngle = 0.24;
    this.controls.minDistance = 20;
    this.controls.maxDistance = 250;
    this.controls.target.set(-2, 1.5, 2);
  }

  _initStudioLighting() {
    // 1. 柔和冷岩环境半球光
    const hemi = new THREE.HemisphereLight(0xafc8e2, 0x101720, 1.06);
    this.scene.add(hemi);

    // 2. 西北侧暖青铜雕刻主光（贴合真实山脊法线）
    const keyLight = new THREE.DirectionalLight(0xffdda6, 1.85);
    keyLight.position.set(-88, 82, -62);
    this.scene.add(keyLight);

    // 3. 东南侧克制冷灰轮廓辅光
    const rimLight = new THREE.DirectionalLight(0x6c90b6, 0.56);
    rimLight.position.set(96, 52, 78);
    this.scene.add(rimLight);

    // 4. 战区追踪暖金色顶侧聚光灯（随相机聚焦平滑移动，突出核心战区、压暗远处边缘山脉）
    this.zoneSpot = new THREE.SpotLight(0xffe4be, 185, 220, Math.PI / 4.2, 0.86, 1.15);
    this.zoneSpot.position.set(0, 62, 18);
    this.zoneSpotTarget = new THREE.Object3D();
    this.zoneSpotTarget.position.set(-2, 2, 4);
    this.scene.add(this.zoneSpot);
    this.scene.add(this.zoneSpotTarget);
    this.zoneSpot.target = this.zoneSpotTarget;
  }

  _initModules() {
    this.sandtable = new RealDemSandtable();
    this.sandtable.setProgressStation(8, true, true);
    this.scene.add(this.sandtable.group);
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      gsap.killTweensOf(this.camera.position);
      gsap.killTweensOf(this.controls.target);
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
    });
  }

  _setL1Visible(visible) {
    if (visible) {
      this.l1RenderActive = true;
      this.sandtable.group.visible = true;
      this.container.classList.remove('stage-hidden');
      this.calloutLayer.classList.remove('stage-hidden');
    } else {
      this.container.classList.add('stage-hidden');
      this.calloutLayer.classList.add('stage-hidden');
      // 立即禁用 3D 渲染叠加并在过渡后隐藏场景组，确保绝无 3D 边角穿透
      this.l1RenderActive = false;
      this.sandtable.group.visible = false;
    }
  }

  _setCallouts(presetName) {
    this.calloutLayer.innerHTML = '';
    this.activeCallouts = [];
    const list = CALLOUT_PRESETS[presetName];
    if (!list) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'callout-leader-svg');
    this.calloutLayer.appendChild(svg);

    list.forEach((item) => {
      const worldPos = this.sandtable.getWorldPosForLonLat(item.lon, item.lat, 0.45);

      const line = document.createElementNS(svgNS, 'polyline');
      line.setAttribute('class', `callout-line side-${item.side}`);
      svg.appendChild(line);

      const dot = document.createElementNS(svgNS, 'circle');
      dot.setAttribute('r', '2.5');
      dot.setAttribute('class', `callout-anchor side-${item.side}`);
      svg.appendChild(dot);

      const tag = document.createElement('div');
      tag.className = `unit-callout side-${item.side}`;
      tag.innerHTML = `<span class="uc-name">${item.label}</span><span class="uc-sub">${item.sub}</span>`;
      this.calloutLayer.appendChild(tag);

      this.activeCallouts.push({ worldPos, item, line, dot, tag });
    });
  }

  /**
   * 屏幕空间智能防碰撞标注避让算法：
   * 1. 读取左上标题卡与右侧剧场卡片的真实占据矩形（Forbidden Zones）
   * 2. 通过多轮排斥与边界钳位迭代，保证所有部队番号牌互不重叠、绝不压盖标题/右侧卡片/字幕区
   * 3. 从真实 3D 投影锚点绘制折线连接至避让后的清晰标签边缘
   */
  _updateCallouts() {
    if (this.activeCallouts.length === 0 || this.mode === 'painting') return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const v = new THREE.Vector3();

    const safeTop = Math.max(88, Math.round(h * 0.085));
    const safeBottom = h*.78;
    const titleZone = { x0: 0, y0: 0, x1: Math.min(540, w * 0.36), y1: Math.max(safeTop + 132,h*.39) };
    const rightLimit = this.hasRightPanel ? w - Math.min(486, Math.max(408, w * 0.27)) : w - 28;
    const leftLimit = 22;

    const placed = [];

    this.activeCallouts.forEach((entry) => {
      const { worldPos, item, line, dot, tag } = entry;
      v.copy(worldPos).project(this.camera);
      if (v.z > 1 || v.z < -1) {
        tag.style.opacity = '0';
        line.style.opacity = '0';
        dot.style.opacity = '0';
        return;
      }

      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      const inView = sx > leftLimit && sx < rightLimit + 20 && sy > safeTop - 10 && sy < safeBottom + 16;

      if (!inView) {
        tag.style.opacity = '0';
        line.style.opacity = '0';
        dot.style.opacity = '0';
        return;
      }

      const bw = tag.offsetWidth || 124;
      const bh = tag.offsetHeight || 40;
      const preferLeft = item.ox < 0;
      let bx = preferLeft ? sx + item.ox - bw : sx + item.ox;
      let by = sy + item.oy - bh * 0.5;

      placed.push({ entry, sx, sy, bx, by, bw, bh });
    });

    // 多轮迭代防重叠与禁区避让
    const pad = 10;
    for (let iter = 0; iter < 16; iter++) {
      for (let i = 0; i < placed.length; i++) {
        const a = placed[i];

        // 避开左上标题区
        if (a.bx < titleZone.x1 && a.bx + a.bw > titleZone.x0 && a.by < titleZone.y1 && a.by + a.bh > titleZone.y0) {
          const pushDown = titleZone.y1 + 8 - a.by;
          const pushRight = titleZone.x1 + 12 - a.bx;
          if (pushDown <= pushRight) a.by += pushDown * 0.7;
          else a.bx += pushRight * 0.7;
        }

        // 钳位在左侧安全区与右侧剧场卡片左缘之间
        if (a.bx < leftLimit) a.bx = leftLimit;
        if (a.bx + a.bw > rightLimit) a.bx = rightLimit - a.bw;
        if (a.by < safeTop) a.by = safeTop;
        if (a.by + a.bh > safeBottom) a.by = safeBottom - a.bh;

        // 两两防叠压推开
        for (let j = i + 1; j < placed.length; j++) {
          const b = placed[j];
          const overlapX = Math.min(a.bx + a.bw + pad, b.bx + b.bw + pad) - Math.max(a.bx, b.bx);
          const overlapY = Math.min(a.by + a.bh + pad, b.by + b.bh + pad) - Math.max(a.by, b.by);
          if (overlapX > 0 && overlapY > 0) {
            if (overlapY <= overlapX) {
              const dir = (a.by + a.bh * 0.5) <= (b.by + b.bh * 0.5) ? -1 : 1;
              a.by += dir * overlapY * 0.52;
              b.by -= dir * overlapY * 0.52;
            } else {
              const dir = (a.bx + a.bw * 0.5) <= (b.bx + b.bw * 0.5) ? -1 : 1;
              a.bx += dir * overlapX * 0.52;
              b.bx -= dir * overlapX * 0.52;
            }
          }
        }
      }
    }

    // 最终边界兜底 + 绘制折线引线
    placed.forEach(({ entry, sx, sy, bx, by, bw, bh }) => {
      const fx = Math.max(leftLimit, Math.min(rightLimit - bw, bx));
      const fy = Math.max(safeTop, Math.min(safeBottom - bh, by));

      const attachRight = fx + bw < sx;
      const ex = attachRight ? fx + bw : fx;
      const ey = fy + bh * 0.5;
      const midX = sx + (ex - sx) * 0.42;

      entry.dot.setAttribute('cx', sx.toFixed(1));
      entry.dot.setAttribute('cy', sy.toFixed(1));
      entry.line.setAttribute(
        'points',
        `${sx.toFixed(1)},${sy.toFixed(1)} ${midX.toFixed(1)},${ey.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`
      );

      entry.tag.style.left = `${fx.toFixed(1)}px`;
      entry.tag.style.top = `${fy.toFixed(1)}px`;
      entry.tag.style.transform = 'none';
      entry.tag.style.opacity = '1';
      entry.line.style.opacity = '1';
      entry.dot.style.opacity = '1';
    });
  }

  _flyCamera(pos, target, duration = 1.65, ease = 'power3.inOut', immediate = false) {
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.controls.target);
    gsap.killTweensOf(this.zoneSpot.position);
    gsap.killTweensOf(this.zoneSpotTarget.position);

    const spotPos = { x: target.x - 16, y: target.y + 52, z: target.z + 14 };
    if (immediate) {
      this.camera.position.set(pos.x, pos.y, pos.z);
      this.controls.target.set(target.x, target.y, target.z);
      this.zoneSpot.position.set(spotPos.x, spotPos.y, spotPos.z);
      this.zoneSpotTarget.position.set(target.x, target.y, target.z);
      this.controls.update();
    } else {
      gsap.to(this.camera.position, { x: pos.x, y: pos.y, z: pos.z, duration, ease });
      gsap.to(this.controls.target, { x: target.x, y: target.y, z: target.z, duration, ease });
      gsap.to(this.zoneSpot.position, { x: spotPos.x, y: spotPos.y, z: spotPos.z, duration, ease });
      gsap.to(this.zoneSpotTarget.position, { x: target.x, y: target.y, z: target.z, duration, ease });
    }
  }

  enterIntro() {
    this.mode = 'intro';
    this.hasRightPanel = false;
    this._setL1Visible(true);
    this.sandtable.clearTacticalArrows();
    this.controls.enabled = true;
    this.scene.fog.density = 0.0014;
    this.sandtable.setProgressStation(8, true, true);
    this._setCallouts(null);
    this._flyCamera({ x: 42, y: 92, z: 168 }, { x: -2, y: 1.5, z: 2 }, 1.2, 'power2.out', true);
  }

  /**
   * L1 3D 战史沙盘运镜（右侧有玻璃剧场卡片时自动左移战区构图重心）
   */
  enterTerrain(stationIndex, preset = null, revealAll = false, shiftLeftForPanel = false, immediate = false) {
    this.mode = 'terrain';
    this.hasRightPanel = shiftLeftForPanel;
    this._setL1Visible(true);
    this.sandtable.clearTacticalArrows();
    this.controls.enabled = true;
    this.scene.fog.density = 0.006;
    this.sandtable.setProgressStation(stationIndex, revealAll, immediate);

    const wp = this.sandtable.getStationWorldPos(stationIndex);
    const xShift = shiftLeftForPanel ? 9.5 : 0;

    if (preset === 'yudu') {
      this.sandtable.showYuduTactics(immediate);
      this._setCallouts('yudu');
      this._flyCamera(
        { x: wp.x - 10 + xShift, y: 28, z: wp.z + 32 },
        { x: wp.x - 6 + xShift, y: wp.y + 0.5, z: wp.z + 1.5 },
        1.7,
        'power3.inOut',
        immediate
      );
    } else if (preset === 'xiangjiang') {
      this.sandtable.showXiangjiangTactics(immediate);
      this._setCallouts('xiangjiang');
      this._flyCamera(
        { x: wp.x + 8 + xShift, y: 30, z: wp.z + 32 },
        { x: wp.x + xShift, y: wp.y + 0.8, z: wp.z + 1.0 },
        1.7,
        'power3.inOut',
        immediate
      );
    } else if (preset === 'chishui') {
      this.sandtable.showChishuiTactics(immediate);
      this._setCallouts('chishui');
      this._flyCamera(
        { x: wp.x + 6 + xShift, y: 29, z: wp.z + 27 },
        { x: wp.x - 1.2 + xShift, y: wp.y + 1.2, z: wp.z - 0.5 },
        1.7,
        'power3.inOut',
        immediate
      );
    } else if (preset === 'luding') {
      this._setCallouts('luding');
      this._flyCamera(
        { x: wp.x + 24 + xShift * 0.4, y: wp.y + 27, z: wp.z + 32 },
        { x: wp.x + xShift * 0.2, y: wp.y + 0.8, z: wp.z },
        1.5,
        'power3.inOut',
        immediate
      );
    } else if (preset === 'jiajin') {
      this._setCallouts('jiajin');
      this._flyCamera(
        { x: wp.x + 26 + xShift * 0.5, y: wp.y + 28, z: wp.z + 36 },
        { x: wp.x + xShift * 0.3, y: wp.y + 1.6, z: wp.z - 5 },
        1.6,
        'power3.inOut',
        immediate
      );
    } else if (preset === 'huining') {
      this.sandtable.setProgressStation(8, true, immediate);
      this.sandtable.showHuiningTactics(immediate);
      this._setCallouts('huining');
      this._flyCamera(
        { x: wp.x + 6 + xShift, y: 46, z: wp.z + 54 },
        { x: wp.x - 4 + xShift, y: wp.y + 1.0, z: wp.z + 8 },
        1.7,
        'power3.inOut',
        immediate
      );
    } else {
      this._setCallouts('overview');
      this._flyCamera({ x: 8, y: 88, z: 118 }, { x: -4, y: 2.5, z: 2 }, 1.5, 'power3.inOut', immediate);
    }

    if (immediate) {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this._updateCallouts();
    }
  }

  setSandboxOptions({ autoOrbit, showCallouts, elevationScale, layers } = {}) {
    if (typeof autoOrbit === 'boolean') this.autoOrbitEnabled = autoOrbit;
    if (typeof showCallouts === 'boolean') {
      this.calloutsVisible = showCallouts;
      this.calloutLayer.style.display = showCallouts ? '' : 'none';
    }
    if (typeof elevationScale === 'number') {
      this.sandtable.setElevationScale(elevationScale);
    }
    if (layers) {
      this.sandtable.setLayerVisibility(layers);
    }
  }

  resetSandboxOverview(immediate = false) {
    this.mode = 'terrain';
    this.hasRightPanel = false;
    this._setL1Visible(true);
    this.controls.enabled = true;
    this.scene.fog.density = 0.0034;
    this._setCallouts('overview');
    this._flyCamera({ x: 16, y: 92, z: 132 }, { x: 0, y: 2.5, z: 2 }, 1.35, 'power3.inOut', immediate);
  }

  /**
   * 切入 L2 纯电影油画画幅时，严格隐藏并冻结 L1 WebGL 3D 沙盘渲染，杜绝边角穿帮
   */
  followRoute(progress,angle,distance,rise,snap=false) {
    const p=this.sandtable.mark(progress);
    const blend=snap ? 1 : .12;
    this.controls.target.lerp(p.clone().add(new THREE.Vector3(0,1.6,0)),blend);
    const pos=p.clone().add(new THREE.Vector3(Math.sin(angle)*distance,rise,Math.cos(angle)*distance));
    this.camera.position.lerp(pos,blend);
    this.zoneSpot.position.set(p.x-9,p.y+26,p.z+10);
    this.zoneSpotTarget.position.copy(p);
    this.sandtable.setContinuousProgress(progress);
    this.controls.update();
  }

  enterPaintingMode() {
    this.mode = 'painting';
    this._setCallouts(null);
    this.sandtable.clearTacticalArrows();
    this.controls.enabled = false;
    this._setL1Visible(false);
  }

  _startLoop() {
    const tick = () => {
      requestAnimationFrame(tick);
      if (!this.l1RenderActive) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.getElapsedTime();

      if (this.mode === 'intro') {
        if (!this.userDragging && this.autoOrbitEnabled) {
          const a = 0.26 + elapsed * 0.07;
          this.camera.position.x = -2 + Math.sin(a) * 168;
          this.camera.position.z = 2 + Math.cos(a) * 164;
          this.camera.position.y = 90 + Math.sin(elapsed * 0.2) * 3.5;
          this.controls.target.set(-2, 1.5, 2);
        }
        this.controls.update();
        this.sandtable.update(elapsed);
      } else if (this.mode === 'terrain') {
        if (!this.userDragging && this.autoOrbitEnabled) {
          const t = this.controls.target;
          const dx = this.camera.position.x - t.x;
          const dz = this.camera.position.z - t.z;
          const ang = dt * 0.022;
          this.camera.position.x = t.x + dx * Math.cos(ang) - dz * Math.sin(ang);
          this.camera.position.z = t.z + dx * Math.sin(ang) + dz * Math.cos(ang);
        }
        this.controls.update();
        this.sandtable.update(elapsed);
        if (this.calloutsVisible) this._updateCallouts();
      }

      this.sandtable.standard.rotation.y=this.controls.getAzimuthalAngle();
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }
}
