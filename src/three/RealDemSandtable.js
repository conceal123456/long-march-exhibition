import * as THREE from 'three';
import gsap from 'gsap';
import demGrid from '../data/demGrid.json';
import demAlbedoUrl from '../assets/dem_albedo_hillshade.jpg';
import demNormalUrl from '../assets/dem_normal.jpg';
import { CHINA_BORDERS } from '../data/chinaBorders.js';
import { STATIONS, ROUTE_SEGMENTS_LL, RIVERS_LL } from '../data/longMarchData.js';

export const WORLD_W = 180;
export const WORLD_D = 138;
const HEIGHT_SCALE = 21.5; // 增强垂直地势夸张，凸显五岭、云贵喀斯特与 4,114m 夹金山压迫感
const BASE_LIFT = 0.75;    // 保证低海拔东部切面仍有清晰地质厚度
const SLAB_BOTTOM_Y = -6.8;

/** 真实经纬度 -> 精确 DEM 3D 平面 (X, Z) */
export function demLonLatToXZ(lon, lat) {
  const u = (lon - demGrid.lonMin) / (demGrid.lonMax - demGrid.lonMin);
  const v = (demGrid.latMax - lat) / (demGrid.latMax - demGrid.latMin);
  return [(u - 0.5) * WORLD_W, (v - 0.5) * WORLD_D];
}

/** 精确双线性采样真实 AWS Terrarium DEM 3D 高度 Y（直达切面四边，保留西高东低真实阶梯剖面） */
export function sampleDemY(x, z) {
  const u = Math.max(0, Math.min(1, x / WORLD_W + 0.5));
  const v = Math.max(0, Math.min(1, z / WORLD_D + 0.5));
  const gx = u * (demGrid.gridW - 1);
  const gy = v * (demGrid.gridH - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(demGrid.gridW - 1, x0 + 1);
  const y1 = Math.min(demGrid.gridH - 1, y0 + 1);
  const fx = gx - x0;
  const fy = gy - y0;

  const g = demGrid.elevGrid;
  const w = demGrid.gridW;
  const e00 = g[y0 * w + x0];
  const e10 = g[y0 * w + x1];
  const e01 = g[y1 * w + x0];
  const e11 = g[y1 * w + x1];
  const meters = (e00 * (1 - fx) + e10 * fx) * (1 - fy) + (e01 * (1 - fx) + e11 * fx) * fy;

  return BASE_LIFT + (Math.min(meters, demGrid.maxMeters) / demGrid.maxMeters) * HEIGHT_SCALE;
}

/**
 * 博物馆高精度实体青铜岩雕战史沙盘 (Diorama Cutaway Slab)
 * - 零科幻粒子、零粗糙圆柱管、零过曝发光球
 * - 实体玄武岩切面四壁 + 拉丝暗金黄铜边框与经纬度刻度标线
 * - 100% 纯哑光岩雕山体 (roughness: 0.97) × 金属微光水系/底座/3D倒角兵棋箭头
 */
export class RealDemSandtable {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'MuseumBronzeRockDiorama';

    this.routeRibbons = [];
    this.tacticalTweens = [];
    this.stationMarkers = [];
    this.timeUniform = { value: 0 };

    this.tacticalGroup = new THREE.Group();
    this.bordersGroup = new THREE.Group();
    this.riversGroup = new THREE.Group();
    this.routesGroup = new THREE.Group();
    this.markersGroup = new THREE.Group();
    this.group.add(this.bordersGroup, this.riversGroup, this.routesGroup, this.markersGroup, this.tacticalGroup);

    this._buildMatteDemMesh();
    this._buildBasaltCutawaySlab();
    this._buildProvinceBorders();
    this._buildMetallicRivers();
    this._buildExtrudedMarchingRibbons();
    this._buildMinimalistMarkers();
    this._makeStandard();
  }

  /** 1. 100% 纯哑光高清真实 DEM 浮雕山体（2560x1920 Albedo + 2048x1536 法线贴图 + 像素级岩雕微粒与抗锯齿等高线 Shader） */
  _buildMatteDemMesh() {
    const segX = 340;
    const segZ = 255;
    const geom = new THREE.PlaneGeometry(WORLD_W, WORLD_D, segX, segZ);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, sampleDemY(x, z));
    }
    geom.computeVertexNormals();

    const loader = new THREE.TextureLoader();
    const tex = loader.load(demAlbedoUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;

    const normTex = loader.load(demNormalUrl);
    normTex.anisotropy = 16;

    // 保持博物馆纯哑光岩雕质感 (roughness=0.96, metalness=0)，叠加高精度法线贴图与程序化微观岩石纹理
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      normalMap: normTex,
      normalScale: new THREE.Vector2(1.38, 1.38),
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.05,
    });

    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vDemLocalPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vDemLocalPos = position;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vDemLocalPos;
           float demHash(vec2 p) {
             p = fract(p * vec2(123.34, 456.21));
             p += dot(p, p + 45.32);
             return fract(p.x * p.y);
           }
           float demNoise(vec2 p) {
             vec2 i = floor(p);
             vec2 f = fract(p);
             f = f * f * (3.0 - 2.0 * f);
             float a = demHash(i);
             float b = demHash(i + vec2(1.0, 0.0));
             float c = demHash(i + vec2(0.0, 1.0));
             float d = demHash(i + vec2(1.0, 1.0));
             return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
           }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           // 近景程序化雕刻微粒岩纹（无论放大多近都保持像素级锐利，彻底告别贴图模糊）
           float g1 = demNoise(vDemLocalPos.xz * 2.4);
           float g2 = demNoise(vDemLocalPos.xz * 7.8);
           float grain = (g1 * 0.6 + g2 * 0.4 - 0.5) * 0.14;
           float relief = dot(diffuseColor.rgb, vec3(.26,.62,.12));
           vec3 mineral = mix(vec3(.052,.083,.116),vec3(.49,.35,.205),smoothstep(.0,.36,relief));
           float frost = smoothstep(10.,18.,vDemLocalPos.y + grain*12.);
           mineral = mix(mineral,vec3(.76,.78,.81),frost);
           diffuseColor.rgb = mineral*(.35+relief*2.1)*(1.+grain);

           // fwidth 数学抗锯齿 1px 精致等高线（在任意拉近距离下永远清晰锐利）
           float hStep = 1.85;
           float coord = vDemLocalPos.y / hStep;
           float fw = max(fwidth(coord), 0.002);
           float line = 1.0 - smoothstep(0.0, fw * 1.35, abs(fract(coord - 0.5) - 0.5));
           float elevMask = smoothstep(1.4, 3.2, vDemLocalPos.y);
           vec3 brassLine = vec3(0.82, 0.70, 0.46);
           diffuseColor.rgb = mix(diffuseColor.rgb, brassLine, line * elevMask * 0.075);`
        );
    };

    this.terrainMesh = new THREE.Mesh(geom, mat);
    this.group.add(this.terrainMesh);
  }

  /** 2. 实体玄武岩切面侧壁 + 展台底座 + 拉丝暗金黄铜镶边与经纬度刻度 */
  _buildBasaltCutawaySlab() {
    const slabGroup = new THREE.Group();
    const hw = WORLD_W / 2;
    const hd = WORLD_D / 2;

    const buildWall = (isNorthSouth, fixedCoord, steps, flipWinding) => {
      const positions = [];
      const colors = [];
      const indices = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = isNorthSouth ? -hw + t * WORLD_W : fixedCoord;
        const z = isNorthSouth ? fixedCoord : -hd + t * WORLD_D;
        const topY = sampleDemY(x, z);

        // 顶边（严密咬合真实 DEM 海拔起伏）
        positions.push(x, topY, z);
        colors.push(0.11, 0.11, 0.12);
        // 底边（平齐落于展台底座）
        positions.push(x, SLAB_BOTTOM_Y, z);
        colors.push(0.04, 0.045, 0.055);

        if (i < steps) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          if (flipWinding) {
            indices.push(a, c, b, b, c, d);
          } else {
            indices.push(a, b, c, b, d, c);
          }
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    const basaltMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.06,
      envMapIntensity: 0.12,
      side: THREE.DoubleSide,
    });

    slabGroup.add(new THREE.Mesh(buildWall(true, hd, 240, false), basaltMat));   // 南壁
    slabGroup.add(new THREE.Mesh(buildWall(true, -hd, 240, true), basaltMat));   // 北壁
    slabGroup.add(new THREE.Mesh(buildWall(false, -hw, 180, false), basaltMat)); // 西壁（青藏高原高耸切面）
    slabGroup.add(new THREE.Mesh(buildWall(false, hw, 180, true), basaltMat));   // 东壁

    // 深墨黑展台基座板
    const plinthGeo = new THREE.BoxGeometry(WORLD_W + 4.4, 2.0, WORLD_D + 4.4);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x090b0f,
      roughness: 0.86,
      metalness: 0.16,
      envMapIntensity: 0.28,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = SLAB_BOTTOM_Y - 1.0;
    slabGroup.add(plinth);

    // 拉丝暗金黄铜外围边框（4 条细锐金属框条，在 RoomEnvironment 下呈现高级金属微光）
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4b476,
      roughness: 0.30,
      metalness: 0.86,
      emissive: 0x2b200e,
      emissiveIntensity: 0.35,
      envMapIntensity: 1.35,
    });

    const outerW = WORLD_W + 5.2;
    const outerD = WORLD_D + 5.2;
    const trimH = 0.68;
    const trimT = 0.55;
    const rimY = SLAB_BOTTOM_Y + 0.06;

    const addBar = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brassMat);
      m.position.set(x, y, z);
      slabGroup.add(m);
    };

    // 外圈拉丝黄铜主框
    addBar(outerW, trimH, trimT, 0, rimY, outerD / 2);
    addBar(outerW, trimH, trimT, 0, rimY, -outerD / 2);
    addBar(trimT, trimH, outerD, -outerW / 2, rimY, 0);
    addBar(trimT, trimH, outerD, outerW / 2, rimY, 0);

    // 内圈极细黄铜嵌线（紧贴玄武岩底缘）
    addBar(WORLD_W + 0.2, 0.16, 0.12, 0, SLAB_BOTTOM_Y + 0.12, hd + 0.08);
    addBar(WORLD_W + 0.2, 0.16, 0.12, 0, SLAB_BOTTOM_Y + 0.12, -hd - 0.08);
    addBar(0.12, 0.16, WORLD_D + 0.2, -hw - 0.08, SLAB_BOTTOM_Y + 0.12, 0);
    addBar(0.12, 0.16, WORLD_D + 0.2, hw + 0.08, SLAB_BOTTOM_Y + 0.12, 0);

    // 经纬度精密黄铜刻度标线（东经 98°E–118°E，北纬 24°N–38°N，每 2° 一刻）
    const tickY = SLAB_BOTTOM_Y + 0.06;
    for (let lon = 98; lon <= 118; lon += 2) {
      const [tx] = demLonLatToXZ(lon, 30);
      const isMajor = lon % 4 === 0;
      const len = isMajor ? 1.55 : 0.9;
      addBar(isMajor ? 0.18 : 0.11, 0.14, len, tx, tickY, hd + 1.1);
      addBar(isMajor ? 0.18 : 0.11, 0.14, len, tx, tickY, -hd - 1.1);
    }
    for (let lat = 24; lat <= 38; lat += 2) {
      const [, tz] = demLonLatToXZ(108, lat);
      const isMajor = lat % 4 === 0;
      const len = isMajor ? 1.55 : 0.9;
      addBar(len, 0.14, isMajor ? 0.18 : 0.11, -hw - 1.1, tickY, tz);
      addBar(len, 0.14, isMajor ? 0.18 : 0.11, hw + 1.1, tickY, tz);
    }

    this.group.add(slabGroup);
  }

  /** 3. 中国真实省界暗铜丝线（紧贴山脊起伏） */
  _buildProvinceBorders() {
    const corridor = [];
    const outer = [];
    for (const ring of CHINA_BORDERS) {
      const dst = ring.inCorridor ? corridor : outer;
      const pts = ring.pts;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (Math.abs(a[0]) > 88 || Math.abs(b[0]) > 88 || Math.abs(a[1]) > 67 || Math.abs(b[1]) > 67) continue;
        dst.push(a[0], sampleDemY(a[0], a[1]) + 0.09, a[1], b[0], sampleDemY(b[0], b[1]) + 0.09, b[1]);
      }
    }
    const mk = (arr, color, opacity) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
    };
    this.bordersGroup.add(mk(outer, 0x7b6f5b, 0.16));
    this.bordersGroup.add(mk(corridor, 0xc4a46b, 0.34));
  }

  /** 通用贴地平面丝带几何体（用于暗影、河流水系与内嵌流光线） */
  _createFlatRibbonGeometry(curve, segments, halfWidth, yOffset = 0.14, taperHead = false) {
    const pts = curve.getPoints(segments);
    const positions = new Float32Array((segments + 1) * 2 * 3);
    const uvs = new Float32Array((segments + 1) * 2 * 2);
    const indices = [];

    for (let i = 0; i <= segments; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(segments, i + 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;

      const t = i / segments;
      const wScale = taperHead ? (0.48 + 0.52 * t) : 1.0;
      const hw = halfWidth * wScale;

      const lx = p.x + nx * hw;
      const lz = p.z + nz * hw;
      const rx = p.x - nx * hw;
      const rz = p.z - nz * hw;

      const base = i * 6;
      positions[base] = lx;
      positions[base + 1] = sampleDemY(lx, lz) + yOffset;
      positions[base + 2] = lz;
      positions[base + 3] = rx;
      positions[base + 4] = sampleDemY(rx, rz) + yOffset;
      positions[base + 5] = rz;

      const uvBase = i * 4;
      uvs[uvBase] = t;
      uvs[uvBase + 1] = 0;
      uvs[uvBase + 2] = t;
      uvs[uvBase + 3] = 1;

      if (i < segments) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return { geo, pts };
  }

  /**
   * 实体微厚度倒角立体丝带几何体 (Extruded Beveled Ribbon)
   * 每个切片包含 4 个横截面顶点：左下贴地 -> 左上倒角顶 -> 右上倒角顶 -> 右下贴地
   * 严格贴合真实山脊起伏，既有漆面厚度立体感又绝不穿模
   */
  _createExtrudedRibbonGeometry(curve, segments, halfWidth, thickness = 0.22, bevelRatio = 0.72, yBase = 0.08, taperHead = false) {
    const pts = curve.getPoints(segments);
    const vertsPerSlice = 4;
    const positions = new Float32Array((segments + 1) * vertsPerSlice * 3);
    const uvs = new Float32Array((segments + 1) * vertsPerSlice * 2);
    const indices = [];

    for (let i = 0; i <= segments; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(segments, i + 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;

      const t = i / segments;
      const wScale = taperHead ? (0.48 + 0.52 * t) : 1.0;
      const hwBot = halfWidth * wScale;
      const hwTop = hwBot * bevelRatio;

      const coords = [
        [p.x + nx * hwBot, p.z + nz * hwBot, yBase, 0.0],
        [p.x + nx * hwTop, p.z + nz * hwTop, yBase + thickness, 0.22],
        [p.x - nx * hwTop, p.z - nz * hwTop, yBase + thickness, 0.78],
        [p.x - nx * hwBot, p.z - nz * hwBot, yBase, 1.0],
      ];

      for (let k = 0; k < 4; k++) {
        const [cx, cz, dy, vCoord] = coords[k];
        const vIdx = i * 4 + k;
        positions[vIdx * 3] = cx;
        positions[vIdx * 3 + 1] = sampleDemY(cx, cz) + dy;
        positions[vIdx * 3 + 2] = cz;
        uvs[vIdx * 2] = t;
        uvs[vIdx * 2 + 1] = vCoord;
      }

      if (i < segments) {
        const s0 = i * 4;
        const s1 = (i + 1) * 4;
        // 左斜倒角面 (0-1), 顶面 (1-2), 右斜倒角面 (2-3)
        for (let f = 0; f < 3; f++) {
          const a = s0 + f;
          const b = s0 + f + 1;
          const c = s1 + f;
          const d = s1 + f + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return { geo, pts, totalIndices: indices.length };
  }

  /** 4. 凹陷河谷中的暗钢蓝金属微光水系丝带 */
  _buildMetallicRivers() {
    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x265c7d,
      roughness: 0.24,
      metalness: 0.56,
      envMapIntensity: 1.1,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });

    for (const r of RIVERS_LL) {
      const pts = r.pts.map(([lon, lat]) => {
        const [x, z] = demLonLatToXZ(lon, lat);
        return new THREE.Vector3(x, sampleDemY(x, z), z);
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const { geo } = this._createFlatRibbonGeometry(curve, 96, 0.20, 0.10, false);
      this.riversGroup.add(new THREE.Mesh(geo, riverMat));
    }
  }

  /** 5. 朱砂红漆面微厚度立体行军丝带 + 内嵌高亮脉冲纹 */
  _buildExtrudedMarchingRibbons() {
    // 第 3 段四渡赤水清晰分层错开四次折返轨迹
    const chishuiCleanLL = [
      [106.92, 27.69],
      [106.55, 28.30], [105.92, 28.58], // 一渡 · 土城（北弧）
      [105.08, 28.18], [104.94, 27.76], // 扎西集结
      [105.62, 27.98], [106.16, 28.20], // 二渡 · 太平渡（中弧）
      [106.84, 28.05], [107.02, 27.62], // 重占遵义
      [106.40, 27.54], [105.66, 27.70], // 三渡 · 茅台（南弧）
      [105.90, 28.08], [106.25, 28.05], // 四渡 · 二郎滩东返
    ];

    const lacquerMat = new THREE.MeshStandardMaterial({
      color: 0xe42e16,
      roughness: 0.28,
      metalness: 0.20,
      emissive: 0xc20b04,
      emissiveIntensity: 0.45,
      envMapIntensity: 0.85,
    });

    for (let i = 0; i < ROUTE_SEGMENTS_LL.length; i++) {
      const rawLL = i === 2 ? chishuiCleanLL : ROUTE_SEGMENTS_LL[i];
      const pts = rawLL.map(([lon, lat]) => {
        const [x, z] = demLonLatToXZ(lon, lat);
        return new THREE.Vector3(x, sampleDemY(x, z), z);
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const segs = i === 2 ? 180 : 96;

      // 极淡底轨参考线
      const { geo: ghostGeo } = this._createFlatRibbonGeometry(curve, segs, 0.12, 0.13, false);
      const ghostMat = new THREE.MeshBasicMaterial({
        color: 0xc8a96a,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.routesGroup.add(new THREE.Mesh(ghostGeo, ghostMat));

      // 实体微厚度倒角朱砂漆面立体丝带（四渡赤水段更纤细以清晰分离四次折返）
      const ribHW = i === 2 ? 0.25 : 0.33;
      const ribH = i === 2 ? 0.18 : 0.23;
      const { geo: bodyGeo, totalIndices } = this._createExtrudedRibbonGeometry(curve, segs, ribHW, ribH, 0.68, 0.08, false);
      bodyGeo.setDrawRange(0, 0);
      const bodyMesh = new THREE.Mesh(bodyGeo, lacquerMat);
      this.routesGroup.add(bodyMesh);

      // 顶面内嵌克制流光脉冲条
      const { geo: pulseGeo } = this._createFlatRibbonGeometry(curve, segs, 0.16, 0.34, false);
      const progressUniform = { value: 0 };
      const pulseMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.timeUniform,
          uProgress: progressUniform,
          uBaseColor: { value: new THREE.Color('#D63A3A') },
          uPulseColor: { value: new THREE.Color('#F5CFA0') },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uProgress;
          uniform vec3 uBaseColor;
          uniform vec3 uPulseColor;
          varying vec2 vUv;

          void main() {
            if (vUv.x > uProgress) discard;
            float core = 1.0 - smoothstep(0.0, 0.44, abs(vUv.y - 0.5));
            float wave = pow(max(0.0, sin(vUv.x * 18.0 - uTime * 3.0)), 6.0);
            float tip = smoothstep(max(0.0, uProgress - 0.045), uProgress, vUv.x);
            vec3 col = mix(uBaseColor, uPulseColor, clamp(0.28 + wave * 0.62 + tip * 0.5, 0.0, 1.0));
            gl_FragColor = vec4(col, core * 0.9);
          }
        `,
      });
      this.routesGroup.add(new THREE.Mesh(pulseGeo, pulseMat));
      this.routeRibbons.push({ curve, bodyGeo, totalIndices, progressUniform, segs });
    }
  }

  /**
   * 6. 实体带倒角冷钢蓝/朱砂红 3D 兵棋箭簇（贴地起伏 + 柔和接地暗影 + 顶面前推扫描纹 + 3D 倒角三角箭簇）
   */
  _addBeveledTacticalArrow(pointsLL, colorHex, halfWidth = 0.66, delay = 0, duration = 1.8, immediate = false) {
    const rawPts = pointsLL.map(([lon, lat]) => {
      const [x, z] = demLonLatToXZ(lon, lat);
      return new THREE.Vector3(x, sampleDemY(x, z), z);
    });
    const curve = new THREE.CatmullRomCurve3(rawPts);
    const segs = 68;

    // 1. 柔和接地暗影
    const { geo: shadowGeo } = this._createFlatRibbonGeometry(curve, segs, halfWidth * 1.18, 0.09, true);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020305,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    shadowGeo.setDrawRange(0, 0);
    this.tacticalGroup.add(new THREE.Mesh(shadowGeo, shadowMat));

    // 2. 带斜切倒角的 3D 立体箭身
    const { geo: shaftGeo, pts, totalIndices } = this._createExtrudedRibbonGeometry(
      curve,
      segs,
      halfWidth,
      0.30,
      0.70,
      0.12,
      true
    );
    shaftGeo.setDrawRange(0, 0);
    const isRed = colorHex.toLowerCase().startsWith('#d') || colorHex.toLowerCase().startsWith('#c');
    const shaftMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: 0.28,
      metalness: 0.42,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: isRed ? 0.32 : 0.26,
      envMapIntensity: 1.05,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    this.tacticalGroup.add(new THREE.Mesh(shaftGeo, shaftMat));

    // 3. 顶面前推斜纹扫描叠加层
    const { geo: chevGeo } = this._createFlatRibbonGeometry(curve, segs, halfWidth * 0.66, 0.44, true);
    const progressU = { value: 0 };
    const chevMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.timeUniform,
        uProgress: progressU,
        uColor: { value: new THREE.Color(colorHex).lerp(new THREE.Color('#ffffff'), 0.38) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uProgress;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          if (vUv.x > uProgress) discard;
          float tailFade = smoothstep(0.0, 0.35, vUv.x);
          float chev = abs(vUv.y - 0.5) * 2.0;
          float stripe = smoothstep(0.60, 0.88, sin((vUv.x * 26.0 - chev * 2.4) - uTime * 3.8));
          gl_FragColor = vec4(uColor, stripe * tailFade * 0.56);
        }
      `,
    });
    this.tacticalGroup.add(new THREE.Mesh(chevGeo, chevMat));

    // 4. 3D 实体倒角三角箭簇 (Extruded Beveled Arrowhead)
    const headShape = new THREE.Shape();
    const headLen = halfWidth * 3.3;
    const headW = halfWidth * 2.15;
    headShape.moveTo(0, headLen * 0.68);
    headShape.lineTo(-headW, -headLen * 0.34);
    headShape.lineTo(0, -headLen * 0.12);
    headShape.lineTo(headW, -headLen * 0.34);
    headShape.closePath();

    const headGeo = new THREE.ExtrudeGeometry(headShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    headGeo.rotateX(-Math.PI / 2);
    const headMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: 0.26,
      metalness: 0.48,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: isRed ? 0.34 : 0.28,
      envMapIntensity: 1.15,
      side: THREE.DoubleSide,
    });
    const headMesh = new THREE.Mesh(headGeo, headMat);
    headMesh.visible = false;
    this.tacticalGroup.add(headMesh);

    const shadowTotal = segs * 6;
    const applyProgress = (p) => {
      const drawnSegs = Math.floor(p * segs);
      shaftGeo.setDrawRange(0, Math.min(totalIndices, drawnSegs * 18));
      shadowGeo.setDrawRange(0, Math.min(shadowTotal, drawnSegs * 6));
      if (p > 0.08) {
        headMesh.visible = true;
        const idx = Math.min(pts.length - 1, Math.floor(p * (pts.length - 1)));
        const prevIdx = Math.max(0, idx - 2);
        const curP = pts[idx];
        const prevP = pts[prevIdx];
        headMesh.position.set(curP.x, sampleDemY(curP.x, curP.z) + 0.16, curP.z);
        const angle = Math.atan2(curP.x - prevP.x, curP.z - prevP.z);
        headMesh.rotation.y = angle + Math.PI;
      }
    };

    if (immediate) {
      progressU.value = 1;
      applyProgress(1);
      return;
    }

    const tw = gsap.to(progressU, {
      value: 1,
      delay,
      duration,
      ease: 'power2.inOut',
      onUpdate: () => applyProgress(progressU.value),
    });
    this.tacticalTweens.push(tw);
  }

  /** 7. 极细 1px 垂直黄铜坐标针 + 贴地同心刻度环（零大灯泡发光球） */
  _buildMinimalistMarkers() {
    const innerRingGeo = new THREE.RingGeometry(0.54, 0.63, 44);
    innerRingGeo.rotateX(-Math.PI / 2);
    const outerRingGeo = new THREE.RingGeometry(1.12, 1.19, 52);
    outerRingGeo.rotateX(-Math.PI / 2);

    STATIONS.forEach((st) => {
      const [x, z] = demLonLatToXZ(st.lon, st.lat);
      const y = sampleDemY(x, z);

      const g = new THREE.Group();
      g.position.set(x, y + 0.18, z);

      // 1px 极细垂直渐隐黄铜坐标针
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 3.6, 0], 3));
      lineGeo.setAttribute('color', new THREE.Float32BufferAttribute([0.88, 0.74, 0.48, 0.05, 0.06, 0.08], 3));
      const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.82 });
      g.add(new THREE.Line(lineGeo, lineMat));

      const rInMat = new THREE.MeshBasicMaterial({
        color: 0xc83232,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rOutMat = new THREE.MeshBasicMaterial({
        color: 0xd4b67c,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      g.add(new THREE.Mesh(innerRingGeo, rInMat));
      g.add(new THREE.Mesh(outerRingGeo, rOutMat));

      this.markersGroup.add(g);
      this.stationMarkers.push({ group: g, rInMat, rOutMat, lineMat, worldPos: new THREE.Vector3(x, y, z) });
    });
  }

  clearTacticalArrows() {
    this.tacticalTweens.forEach((tw) => tw.kill());
    this.tacticalTweens = [];
    while (this.tacticalGroup.children.length > 0) {
      const c = this.tacticalGroup.children[0];
      c.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      this.tacticalGroup.remove(c);
    }
  }

  /** 第 1 章：于都夜渡启程态势（红军西出瑞金夜渡于都河 vs 国民党第一道封锁线） */
  showYuduTactics(immediate = false) {
    this.clearTacticalArrows();
    // 红军启程西进锋矢
    this._addBeveledTacticalArrow(
      [[116.03, 25.89], [115.42, 25.94], [114.68, 25.44], [113.85, 25.36]],
      '#D63A3A',
      0.48,
      0.2,
      2.2,
      immediate
    );
    // 国民党北面与西面碉堡封锁压迫箭簇
    this._addBeveledTacticalArrow([[115.45, 27.15], [115.22, 26.38]], '#387EB4', 0.62, 0.35, 1.7, immediate);
    this._addBeveledTacticalArrow([[113.95, 26.42], [114.25, 25.72]], '#387EB4', 0.62, 0.55, 1.7, immediate);
    this._addBeveledTacticalArrow([[114.85, 24.42], [114.55, 25.12]], '#387EB4', 0.62, 0.75, 1.7, immediate);
  }

  /** 第 2 章：湘江三面合围 3D 倒角实体兵棋 */
  showXiangjiangTactics(immediate = false) {
    this.clearTacticalArrows();
    this._addBeveledTacticalArrow([[111.68, 27.18], [111.34, 26.52], [111.06, 26.02]], '#387EB4', 0.74, 0.2, 1.9, immediate);
    this._addBeveledTacticalArrow([[111.24, 24.42], [111.08, 25.02], [110.98, 25.54]], '#387EB4', 0.74, 0.38, 1.9, immediate);
    this._addBeveledTacticalArrow([[112.98, 25.68], [112.22, 25.72], [111.46, 25.76]], '#387EB4', 0.74, 0.56, 1.9, immediate);
    // 红军中央突围锋矢
    this._addBeveledTacticalArrow([[112.08, 25.56], [111.35, 25.70], [110.95, 25.78], [110.02, 26.00]], '#DE3F3F', 0.46, 0.78, 2.2, immediate);
  }

  /** 第 3 章：四渡赤水蓝军 40 万重兵扑空 3D 兵棋 */
  showChishuiTactics(immediate = false) {
    this.clearTacticalArrows();
    this._addBeveledTacticalArrow([[105.45, 29.38], [105.82, 28.68]], '#387EB4', 0.66, 0.25, 1.7, immediate);
    this._addBeveledTacticalArrow([[107.88, 27.95], [106.95, 27.82]], '#387EB4', 0.66, 0.55, 1.7, immediate);
    this._addBeveledTacticalArrow([[104.62, 28.48], [105.30, 28.02]], '#387EB4', 0.66, 0.85, 1.7, immediate);
    this._addBeveledTacticalArrow([[107.48, 26.72], [106.78, 27.25]], '#387EB4', 0.66, 1.15, 1.7, immediate);
  }

  /** 第 6 章：红一、红二、红四三大主力从三路汇合甘肃会宁与将台堡 */
  showHuiningTactics(immediate = false) {
    this.clearTacticalArrows();
    // 红一方面军（陕北吴起镇西进会宁/将台堡迎接）
    this._addBeveledTacticalArrow(
      [[108.18, 36.92], [107.05, 36.52], [106.02, 36.05], [105.12, 35.72]],
      '#DF4040',
      0.56,
      0.2,
      2.0,
      immediate
    );
    // 红二方面军（由湘鄂川黔经云南、川西甘孜北上陇南会师将台堡/会宁）
    this._addBeveledTacticalArrow(
      [[100.35, 29.85], [100.78, 31.65], [102.35, 33.42], [104.18, 34.48], [105.28, 35.62]],
      '#D97B38',
      0.52,
      0.45,
      2.2,
      immediate
    );
    // 红四方面军（由川西甘孜阿坝北上穿越草地甘南直抵会宁）
    this._addBeveledTacticalArrow(
      [[101.65, 31.38], [102.88, 32.85], [103.65, 34.12], [104.48, 34.98], [105.05, 35.69]],
      '#C9A258',
      0.52,
      0.65,
      2.2,
      immediate
    );
  }

  setProgressStation(stationIndex, revealAll = false, immediate = false) {
    this.routeRibbons.forEach((r, idx) => {
      const target = revealAll || idx < stationIndex ? 1 : 0;
      gsap.killTweensOf(r.progressUniform);
      const applyDraw = () => {
        const segsDrawn = Math.round(r.progressUniform.value * r.segs);
        r.bodyGeo.setDrawRange(0, Math.min(r.totalIndices, segsDrawn * 18));
      };
      if (immediate) {
        r.progressUniform.value = target;
        applyDraw();
      } else {
        gsap.to(r.progressUniform, {
          value: target,
          duration: target > r.progressUniform.value ? 1.4 : 0.4,
          ease: 'power2.out',
          onUpdate: applyDraw,
        });
      }
    });

    this.stationMarkers.forEach((m, idx) => {
      const isAct = idx === stationIndex && !revealAll;
      const isVis = idx <= stationIndex || revealAll;
      m.lineMat.opacity = isAct ? 0.96 : isVis ? 0.48 : 0.22;
      m.rInMat.opacity = isAct ? 1.0 : isVis ? 0.58 : 0.25;
      m.rOutMat.opacity = isAct ? 0.88 : isVis ? 0.35 : 0.16;
    });
  }

  setLayerVisibility({ routes, tactics, rivers, borders, markers } = {}) {
    if (typeof routes === 'boolean') this.routesGroup.visible = routes;
    if (typeof tactics === 'boolean') this.tacticalGroup.visible = tactics;
    if (typeof rivers === 'boolean') this.riversGroup.visible = rivers;
    if (typeof borders === 'boolean') this.bordersGroup.visible = borders;
    if (typeof markers === 'boolean') this.markersGroup.visible = markers;
  }

  /** 动态调整 3D 山脉纵深夸大倍率（0.6x 平面推演 ~ 1.8x 雪峰震撼剖面） */
  setElevationScale(scaleY = 1.0) {
    const s = Math.max(0.55, Math.min(2.0, Number(scaleY) || 1.0));
    this.group.scale.y = s;
  }

  /** 连续时间轴推演进度 (0..1) 实时绘制全段行军路线 */
  setContinuousProgress(t01) {
    const t = Math.max(0, Math.min(1, Number(t01) || 0));
    const totalSegs = this.routeRibbons.length;
    const scaled = t * totalSegs;
    this.routeRibbons.forEach((r, idx) => {
      gsap.killTweensOf(r.progressUniform);
      const localP = Math.max(0, Math.min(1, scaled - idx));
      r.progressUniform.value = localP;
      const segsDrawn = Math.round(localP * r.segs);
      r.bodyGeo.setDrawRange(0, Math.min(r.totalIndices, segsDrawn * 18));
    });
    const activeStation = Math.min(STATIONS.length - 1, Math.floor(t * (STATIONS.length - 1) + 0.001));
    this.stationMarkers.forEach((m, idx) => {
      const isAct = idx === activeStation;
      const isVis = idx <= activeStation;
      m.lineMat.opacity = isAct ? 0.98 : isVis ? 0.56 : 0.2;
      m.rInMat.opacity = isAct ? 1.0 : isVis ? 0.65 : 0.22;
      m.rOutMat.opacity = isAct ? 0.92 : isVis ? 0.4 : 0.14;
    });
  }

  getStationWorldPos(stationIndex) {
    const st = STATIONS[stationIndex];
    const [x, z] = demLonLatToXZ(st.lon, st.lat);
    return new THREE.Vector3(x, sampleDemY(x, z) * this.group.scale.y, z);
  }

  getWorldPosForLonLat(lon, lat, yExtra = 0.45) {
    const [x, z] = demLonLatToXZ(lon, lat);
    return new THREE.Vector3(x, sampleDemY(x, z) * this.group.scale.y + yExtra, z);
  }

  _makeStandard() {
    this.standard = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.055,.09,6,12),
      new THREE.MeshStandardMaterial({color:0xffd38c,metalness:.35,roughness:.4}));
    pole.position.y=3;
    this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.65,2.16,30,12),
      new THREE.MeshStandardMaterial({side:THREE.DoubleSide,color:0xf5220a,emissive:0x780900,roughness:.82}));
    this.cloth.position.set(1.825,4.85,0);
    const light=new THREE.PointLight(0xffb964,12,8);
    light.position.y=2.1;
    this.standard.add(pole,this.cloth,light);
    this.markersGroup.add(this.standard);
    this.standard.visible=false;
  }

  mark(progress) {
    const u=THREE.MathUtils.clamp(progress,0,1)*this.routeRibbons.length;
    const i=Math.min(Math.floor(u),this.routeRibbons.length-1);
    const p=this.routeRibbons[i].curve.getPoint(u-i);
    p.y=sampleDemY(p.x,p.z);
    this.standard.position.copy(p);
    this.standard.scale.y=1/this.group.scale.y;
    this.standard.visible=true;
    p.y*=this.group.scale.y;
    return p;
  }

  update(elapsed) {
    if(this.standard.visible) {
      const {position,uv}=this.cloth.geometry.attributes;
      for(let i=0;i<position.count;i++){
        const u=uv.getX(i),v=uv.getY(i);
        const phase=8*u-3.8*elapsed+v*.65;
        position.setZ(i,u*(.45*Math.sin(phase)+.13*Math.sin(phase*2.1)));
        position.setY(i,(v-.5)*2.16 + u*(.16*Math.cos(phase)-.2));
      }
      position.needsUpdate=true;
      this.cloth.geometry.computeVertexNormals();
    }
    this.timeUniform.value = elapsed;
  }
}
