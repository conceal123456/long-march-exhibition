/**
 * 红军长征交互式数字展馆 — 高精度 SVG 战术地图与镜头控制引擎
 * 负责：省界/等高线/水系绘制、渐进发光行军路径动画、四渡赤水战术标注、丝滑 Pan & Zoom 镜头
 */
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  class TacticalMap {
    constructor(svgEl, data, onSelectStation) {
      this.svg = svgEl;
      this.data = data;
      this.onSelectStation = onSelectStation;

      this.viewportW = window.innerWidth;
      this.viewportH = window.innerHeight;
      this.drawerHidden = false;
      this.activeIndex = 0;
      this.isOverview = false;

      // 镜头状态（实时插值）
      this.cam = { x: 640, y: 460, zoom: 1.35 };
      this.targetCam = { x: 640, y: 460, zoom: 1.35 };
      this.animatingCam = false;

      // 拖拽交互状态
      this.isDragging = false;
      this.dragStart = null;

      this.segmentPaths = [];
      this.nodeGroups = [];
      this.chishuiGroup = null;
      this.auxGroup = null;

      this._buildSVG();
      this._bindInteractions();
      this._updateViewBox();
      window.addEventListener('resize', () => {
        this._updateViewBox();
        if (this.isOverview) {
          this.focusOverview(true);
        } else {
          this.focusStation(this.activeIndex, true);
        }
      });
    }

    _updateViewBox() {
      this.viewportW = window.innerWidth;
      this.viewportH = window.innerHeight;
      this.svg.setAttribute('viewBox', `0 0 ${this.viewportW} ${this.viewportH}`);
    }

    _getVisibleCenter() {
      const hudH = this.viewportW <= 1400 ? 60 : 68;
      const elevH = this.viewportW <= 1400 ? 128 : 142;
      const drawerW = this.drawerHidden ? 0 : (this.viewportW <= 1400 ? 376 : 434);
      return {
        cx: (this.viewportW - drawerW) * 0.5,
        cy: hudH + (this.viewportH - hudH - elevH) * 0.5,
        availW: this.viewportW - drawerW - 60,
        availH: this.viewportH - hudH - elevH - 50
      };
    }

    _buildSVG() {
      this.svg.innerHTML = '';

      // 1. 滤镜与渐变定义
      const defs = el('defs', {}, this.svg);
      const glow = el('filter', {
        id: 'routeGlowFilter',
        x: '-30%', y: '-30%', width: '160%', height: '160%'
      }, defs);
      el('feGaussianBlur', { stdDeviation: '3.6', result: 'blur' }, glow);

      const nodeGlow = el('filter', {
        id: 'nodeGlowFilter',
        x: '-80%', y: '-80%', width: '260%', height: '260%'
      }, defs);
      el('feGaussianBlur', { stdDeviation: '2.2', result: 'blur' }, nodeGlow);
      const merge = el('feMerge', {}, nodeGlow);
      el('feMergeNode', { in: 'blur' }, merge);
      el('feMergeNode', { in: 'SourceGraphic' }, merge);

      // 镜头根节点
      this.cameraGroup = el('g', { id: 'camera-root' }, this.svg);

      // 2. 战术经纬网格层
      const gridLayer = el('g', { id: 'layer-grid' }, this.cameraGroup);
      for (let x = -200; x <= 1700; x += 45) {
        const major = (x - 205) % 180 === 0;
        el('line', {
          x1: x, y1: -200, x2: x, y2: 1200,
          class: major ? 'grid-line-major' : 'grid-line'
        }, gridLayer);
        if (major && x >= 180 && x <= 1250) {
          const lon = Math.round(109.2 + (x - 640) / (41.0 * 0.8616));
          const lbl = el('text', { x: x + 4, y: 178, class: 'grid-coord-text' }, gridLayer);
          lbl.textContent = `${lon}°E`;
        }
      }
      for (let y = -150; y <= 1150; y += 45) {
        const major = (y - 165) % 180 === 0;
        el('line', {
          x1: -200, y1: y, x2: 1700, y2: y,
          class: major ? 'grid-line-major' : 'grid-line'
        }, gridLayer);
        if (major && y >= 150 && y <= 820) {
          const lat = Math.round(30.8 - (y - 460) / 41.0);
          const lbl = el('text', { x: 204, y: y - 4, class: 'grid-coord-text' }, gridLayer);
          lbl.textContent = `${lat}°N`;
        }
      }

      // 3. 中国省级行政轮廓层（真实离线标准轮廓）
      const provLayer = el('g', { id: 'layer-provinces' }, this.cameraGroup);
      const provLabelLayer = el('g', { id: 'layer-province-labels' }, this.cameraGroup);
      for (const prov of this.data.provinces) {
        el('path', {
          d: prov.d,
          class: prov.inCorridor ? 'province-shape in-corridor' : 'province-shape',
          'data-name': prov.name
        }, provLayer);

        if (prov.center && prov.center[0] > 180 && prov.center[0] < 1180 && prov.center[1] > 110 && prov.center[1] < 800) {
          const txt = el('text', {
            x: prov.center[0],
            y: prov.center[1],
            class: prov.inCorridor ? 'province-label in-corridor' : 'province-label'
          }, provLabelLayer);
          txt.textContent = prov.short;
        }
      }

      // 4. 山脉地形等高线层
      const contourLayer = el('g', { id: 'layer-contours' }, this.cameraGroup);
      for (const c of this.data.contours) {
        el('path', {
          d: c.d,
          class: c.level >= 2 ? 'contour-ring level-high' : 'contour-ring'
        }, contourLayer);
      }

      // 5. 主要战略水系层（湘江、赤水河、乌江、金沙江、大渡河、黄河上游）
      const riverLayer = el('g', { id: 'layer-rivers' }, this.cameraGroup);
      for (const r of this.data.rivers) {
        el('path', { d: r.d, class: 'river-path' }, riverLayer);
        const rTxt = el('text', {
          x: r.labelPt[0],
          y: r.labelPt[1],
          class: 'river-label'
        }, riverLayer);
        rTxt.textContent = r.name;
      }

      // 6. 路线底轨（全线虚线参考）
      const routeGhostLayer = el('g', { id: 'layer-route-ghost' }, this.cameraGroup);
      for (const d of this.data.routeSegments) {
        el('path', { d, class: 'route-ghost' }, routeGhostLayer);
      }

      // 7. 辅助历史路线（三大主力会师态势与陕北吴起镇标注）
      this.auxGroup = el('g', { id: 'layer-aux-reunion' }, this.cameraGroup);
      el('path', { d: this.data.auxPaths.red1_wuqi, class: 'aux-route', id: 'aux-wuqi' }, this.auxGroup);
      el('path', { d: this.data.auxPaths.red2_converge, class: 'aux-route', id: 'aux-red2' }, this.auxGroup);
      el('path', { d: this.data.auxPaths.red4_converge, class: 'aux-route', id: 'aux-red4' }, this.auxGroup);

      const wuqiPt = this.data.auxPaths.wuqi_pt;
      const wuqiMark = el('g', { class: 'aux-route', id: 'aux-wuqi-mark' }, this.auxGroup);
      el('circle', { cx: wuqiPt[0], cy: wuqiPt[1], r: 3.2, fill: '#C8A96A', stroke: '#0D0F12', 'stroke-width': 0.8 }, wuqiMark);
      const wuqiLbl = el('text', {
        x: wuqiPt[0] + 6, y: wuqiPt[1] + 3,
        fill: '#C8A96A', 'font-family': 'var(--font-serif)', 'font-size': '8px'
      }, wuqiMark);
      wuqiLbl.textContent = '吴起镇 (1935.10)';

      // 8. 动态朱砂红行军路线层（支持 stroke-dashoffset 逐段绘制）
      const routeActiveLayer = el('g', { id: 'layer-route-active' }, this.cameraGroup);
      this.segmentPaths = this.data.routeSegments.map((d) => {
        const glowPath = el('path', { d, class: 'route-glow' }, routeActiveLayer);
        const mainPath = el('path', { d, class: 'route-active' }, routeActiveLayer);
        const flowPath = el('path', { d, class: 'route-flow-dash' }, routeActiveLayer);
        const len = mainPath.getTotalLength();

        [glowPath, mainPath].forEach((p) => {
          p.style.strokeDasharray = `${len}`;
          p.style.strokeDashoffset = `${len}`;
        });
        flowPath.style.opacity = '0';

        return { glowPath, mainPath, flowPath, len, drawn: false };
      });

      // 9. 四渡赤水战术标注叠加层
      this.chishuiGroup = el('g', { id: 'layer-chishui', class: 'chishui-overlay' }, this.cameraGroup);
      for (const c of this.data.chishuiCrossings) {
        const g = el('g', { transform: `translate(${c.pt[0]}, ${c.pt[1]})` }, this.chishuiGroup);
        el('circle', { cx: 0, cy: 0, r: 1.9, class: 'chishui-dot' }, g);
        el('line', {
          x1: 0, y1: 0, x2: c.dx * 0.72, y2: c.dy * 0.72,
          stroke: 'rgba(200,169,106,0.5)', 'stroke-width': 0.5
        }, g);
        const boxW = 36;
        const boxH = 10.5;
        const bx = c.dx < 0 ? c.dx - boxW + 4 : c.dx - 2;
        const by = c.dy - 6;
        el('rect', { x: bx, y: by, width: boxW, height: boxH, rx: 1.2, class: 'chishui-tag-bg' }, g);
        const txt = el('text', { x: bx + 2.5, y: by + 7.2, class: 'chishui-tag-text' }, g);
        txt.textContent = c.label;
      }

      // 10. 九大核心站点节点层
      const nodesLayer = el('g', { id: 'layer-nodes' }, this.cameraGroup);
      // 精细定制标签偏移避免重叠（如遵义与四渡赤水、泸定桥与夹金山）
      const labelOffsets = [
        { dx: 12, dy: -6 },   // 1 瑞金
        { dx: 12, dy: 14 },   // 2 湘江
        { dx: 14, dy: 12 },   // 3 遵义
        { dx: -76, dy: -16 }, // 4 四渡赤水
        { dx: -78, dy: 12 },  // 5 金沙江
        { dx: -78, dy: 4 },   // 6 泸定桥
        { dx: 14, dy: -12 },  // 7 夹金山
        { dx: 14, dy: -4 },   // 8 松潘草地
        { dx: 14, dy: -8 }    // 9 会宁
      ];

      this.nodeGroups = this.data.stations.map((st, idx) => {
        const g = el('g', {
          class: 'station-node',
          transform: `translate(${st.pt[0]}, ${st.pt[1]})`,
          'data-index': idx
        }, nodesLayer);

        // 雷达双脉冲波纹
        el('circle', { cx: 0, cy: 0, r: 5.5, class: 'radar-pulse radar-pulse-1' }, g);
        el('circle', { cx: 0, cy: 0, r: 5.5, class: 'radar-pulse radar-pulse-2' }, g);

        // 瞄准十字准星
        const ret = el('g', { class: 'node-reticle' }, g);
        el('line', { x1: -14, y1: 0, x2: -8, y2: 0 }, ret);
        el('line', { x1: 8, y1: 0, x2: 14, y2: 0 }, ret);
        el('line', { x1: 0, y1: -14, x2: 0, y2: -8 }, ret);
        el('line', { x1: 0, y1: 8, x2: 0, y2: 14 }, ret);

        // 外环与核心点
        el('circle', { cx: 0, cy: 0, r: 5.2, class: 'node-ring-outer' }, g);
        el('circle', { cx: 0, cy: 0, r: 2.4, class: 'node-core', filter: 'url(#nodeGlowFilter)' }, g);

        // 标签牌
        const off = labelOffsets[idx] || { dx: 12, dy: -6 };
        const lblG = el('g', {
          class: 'node-label-group',
          transform: `translate(${off.dx}, ${off.dy})`
        }, g);

        const bgW = st.name.length >= 6 ? 78 : 66;
        el('rect', { x: 0, y: -11, width: bgW, height: 22, rx: 1.5, class: 'node-label-bg' }, lblG);
        const nameTxt = el('text', { x: 5, y: -1, class: 'node-label-name' }, lblG);
        nameTxt.textContent = st.name;
        const dateTxt = el('text', { x: 5, y: 8, class: 'node-label-date' }, lblG);
        dateTxt.textContent = st.date;

        // 点击热区
        el('circle', { cx: 0, cy: 0, r: 16, class: 'node-hit-area' }, g);

        g.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.onSelectStation) this.onSelectStation(idx);
        });

        return { g, lblG, off, st };
      });
    }

    _bindInteractions() {
      const stage = this.svg.parentElement;

      stage.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        this.isDragging = true;
        this.dragStart = { x: e.clientX, y: e.clientY, camX: this.cam.x, camY: this.cam.y };
        this.animatingCam = false;
      });

      window.addEventListener('mousemove', (e) => {
        if (!this.isDragging || !this.dragStart) return;
        const dx = (e.clientX - this.dragStart.x) / this.cam.zoom;
        const dy = (e.clientY - this.dragStart.y) / this.cam.zoom;
        this.cam.x = this.dragStart.camX - dx;
        this.cam.y = this.dragStart.camY - dy;
        this.targetCam.x = this.cam.x;
        this.targetCam.y = this.cam.y;
        this._applyCameraTransform();
      });

      window.addEventListener('mouseup', () => {
        this.isDragging = false;
        this.dragStart = null;
      });

      stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.14 : 0.88;
        const nextZoom = Math.max(0.95, Math.min(6.0, this.targetCam.zoom * factor));
        this.targetCam.zoom = nextZoom;
        this._ensureCameraLoop();
      }, { passive: false });
    }

    setDrawerHidden(hidden) {
      this.drawerHidden = hidden;
      if (this.isOverview) {
        this.focusOverview(false);
      } else {
        this.focusStation(this.activeIndex, false);
      }
    }

    /**
     * 切换至指定站点：更新路径绘制进度、节点高亮状态与平滑镜头
     */
    setStation(index, instant = false) {
      const prevIndex = this.activeIndex;
      this.activeIndex = index;
      this.isOverview = false;

      // 1. 渐进式路线绘制动画 (stroke-dashoffset)
      this.segmentPaths.forEach((seg, segIdx) => {
        const shouldDraw = segIdx < index;
        if (shouldDraw) {
          const isNewlyRevealed = !instant && segIdx >= prevIndex;
          const dur = isNewlyRevealed ? '1.15s' : '0.45s';
          [seg.glowPath, seg.mainPath].forEach((p) => {
            p.style.transition = `stroke-dashoffset ${dur} cubic-bezier(0.22, 1, 0.36, 1)`;
            p.style.strokeDashoffset = '0';
          });
          seg.flowPath.style.transition = 'opacity 0.6s ease 0.25s';
          seg.flowPath.style.opacity = segIdx === index - 1 ? '0.88' : '0.32';
          seg.drawn = true;
        } else {
          [seg.glowPath, seg.mainPath].forEach((p) => {
            p.style.transition = 'stroke-dashoffset 0.55s ease';
            p.style.strokeDashoffset = `${seg.len}`;
          });
          seg.flowPath.style.transition = 'opacity 0.25s ease';
          seg.flowPath.style.opacity = '0';
          seg.drawn = false;
        }
      });

      // 2. 四渡赤水战术标注显隐
      if (this.chishuiGroup) {
        this.chishuiGroup.classList.toggle('visible', index === 3);
      }

      // 3. 三军会师辅助汇合线显隐
      if (this.auxGroup) {
        this.auxGroup.querySelectorAll('.aux-route').forEach((node) => {
          node.classList.toggle('visible', index === 8);
        });
      }

      // 4. 更新节点状态
      this.nodeGroups.forEach(({ g }, idx) => {
        g.classList.toggle('active', idx === index);
        g.classList.toggle('visited', idx <= index);
      });

      // 5. 平滑聚焦镜头
      this.focusStation(index, instant);
    }

    focusStation(index, instant = false) {
      this.isOverview = false;
      const st = this.data.stations[index];
      const scaleFactor = Math.min(this.viewportW / 1920, this.viewportH / 1080);
      const baseZoom = st.cameraZoom * Math.max(0.76, scaleFactor * 1.16);

      this.targetCam = {
        x: st.pt[0],
        y: st.pt[1],
        zoom: baseZoom
      };

      if (instant) {
        this.cam = { ...this.targetCam };
        this._applyCameraTransform();
      } else {
        this._ensureCameraLoop();
      }
    }

    focusOverview(instant = false) {
      this.isOverview = true;
      const vis = this._getVisibleCenter();
      // 长征走廊主跨度 x: 350..920 (570), y: 215..705 (490)
      const zoomX = vis.availW / 640;
      const zoomY = vis.availH / 530;
      const zoom = Math.min(zoomX, zoomY, 2.05);

      this.targetCam = {
        x: 632,
        y: 468,
        zoom: Math.max(1.05, zoom)
      };

      // 全景时显示全线路径并保留四渡赤水与三军会师微弱辅助
      this.segmentPaths.forEach((seg) => {
        [seg.glowPath, seg.mainPath].forEach((p) => {
          p.style.transition = 'stroke-dashoffset 0.9s cubic-bezier(0.22, 1, 0.36, 1)';
          p.style.strokeDashoffset = '0';
        });
        seg.flowPath.style.opacity = '0.45';
      });
      if (this.auxGroup) {
        this.auxGroup.querySelectorAll('.aux-route').forEach((n) => n.classList.add('visible'));
      }

      if (instant) {
        this.cam = { ...this.targetCam };
        this._applyCameraTransform();
      } else {
        this._ensureCameraLoop();
      }
    }

    _ensureCameraLoop() {
      if (this.animatingCam) return;
      this.animatingCam = true;
      const step = () => {
        if (!this.animatingCam) return;
        const ease = 0.085;
        this.cam.x += (this.targetCam.x - this.cam.x) * ease;
        this.cam.y += (this.targetCam.y - this.cam.y) * ease;
        this.cam.zoom += (this.targetCam.zoom - this.cam.zoom) * ease;

        this._applyCameraTransform();

        const done =
          Math.abs(this.targetCam.x - this.cam.x) < 0.08 &&
          Math.abs(this.targetCam.y - this.cam.y) < 0.08 &&
          Math.abs(this.targetCam.zoom - this.cam.zoom) < 0.002;

        if (done) {
          this.cam = { ...this.targetCam };
          this._applyCameraTransform();
          this.animatingCam = false;
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    }

    _applyCameraTransform() {
      const vis = this._getVisibleCenter();
      const tx = vis.cx - this.cam.x * this.cam.zoom;
      const ty = vis.cy - this.cam.y * this.cam.zoom;
      this.cameraGroup.setAttribute(
        'transform',
        `translate(${tx.toFixed(2)}, ${ty.toFixed(2)}) scale(${this.cam.zoom.toFixed(4)})`
      );

      // 反向微调节点标牌比例，避免高倍缩放时文字过大
      const invScale = Math.max(0.42, Math.min(1.05, 1.35 / Math.pow(this.cam.zoom, 0.72)));
      for (const item of this.nodeGroups) {
        item.lblG.setAttribute(
          'transform',
          `translate(${(item.off.dx * invScale).toFixed(1)}, ${(item.off.dy * invScale).toFixed(1)}) scale(${invScale.toFixed(3)})`
        );
      }

      // 动态更新左下角比例尺公里数
      const scaleReadout = document.getElementById('map-scale-km');
      if (scaleReadout) {
        // 1度纬度≈111km，41px = 1度 => 1px ≈ 2.707km (在zoom=1时)
        // 84px 屏幕比例尺代表的实际公里数：
        const km = Math.round((84 / this.cam.zoom) * 2.707 / 10) * 10;
        scaleReadout.textContent = `${Math.max(20, km)} KM`;
      }
    }
  }

  window.TacticalMap = TacticalMap;
})();
