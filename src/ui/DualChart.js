const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * 底部双模式动态剖面图控制器
 * 模式 1：elevation — 长征沿线动态海拔剖面 (210m -> 4,114m 夹金山 -> 3,550m 草地 -> 1,740m 会宁)
 * 模式 2：troops    — 红军兵力变化曲线 (8.6万 -> 湘江骤降3万 -> 吴起镇7千余 -> 会宁三军会师约7万)
 */
export class DualChart {
  constructor(svgEl, profileData, stations, onSelectStation) {
    this.svg = svgEl;
    this.profile = profileData;
    this.stations = stations;
    this.onSelectStation = onSelectStation;

    this.mode = 'elevation'; // 'elevation' | 'troops'
    this.currentStationIdx = 0;

    this.W = 1200;
    this.H = 62;
    this.padL = 48;
    this.padR = 16;
    this.padT = 10;
    this.padB = 9;

    this.points = [];
    this.cursorX = this.padL;
    this.cursorY = this.H - this.padB;
    this.targetX = this.padL;
    this.targetY = this.H - this.padB;
    this._animId = null;

    this._render();
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this._render();
    this.setStation(this.currentStationIdx, true);
  }

  _getMaxVal() {
    return this.mode === 'elevation' ? 4500 : 95000;
  }

  _getValue(pt) {
    return this.mode === 'elevation' ? pt.elev : pt.troops;
  }

  _coord(idx, val) {
    const usableW = this.W - this.padL - this.padR;
    const usableH = this.H - this.padT - this.padB;
    const x = this.padL + (idx / (this.profile.length - 1)) * usableW;
    const y = this.padT + (1 - Math.min(val, this._getMaxVal()) / this._getMaxVal()) * usableH;
    return { x, y };
  }

  _render() {
    this.svg.setAttribute('viewBox', `0 0 ${this.W} ${this.H}`);
    this.svg.setAttribute('preserveAspectRatio', 'none');
    this.svg.innerHTML = '';

    const isElev = this.mode === 'elevation';
    const defs = document.createElementNS(SVG_NS, 'defs');
    defs.innerHTML = `
      <linearGradient id="dualBgGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${isElev ? '#C8A96A' : '#3BA4E8'}" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="${isElev ? '#C8A96A' : '#3BA4E8'}" stop-opacity="0.01"/>
      </linearGradient>
      <linearGradient id="dualActGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${isElev ? '#E04248' : '#E6B85C'}" stop-opacity="0.46"/>
        <stop offset="100%" stop-color="${isElev ? '#B8292F' : '#B8292F'}" stop-opacity="0.04"/>
      </linearGradient>
      <clipPath id="dualClip">
        <rect id="dual-clip-rect" x="0" y="0" width="${this.padL}" height="${this.H}"/>
      </clipPath>
    `;
    this.svg.appendChild(defs);

    const ticks = isElev
      ? [{ v: 0, t: '0m' }, { v: 2000, t: '2000m' }, { v: 4000, t: '4000m' }]
      : [{ v: 0, t: '0' }, { v: 40000, t: '4万' }, { v: 86000, t: '8.6万' }];

    ticks.forEach(({ v, t }) => {
      const y = this._coord(0, v).y;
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
      lbl.textContent = t;
      this.svg.appendChild(lbl);
    });

    this.points = this.profile.map((pt, i) => ({ ...pt, ...this._coord(i, this._getValue(pt)) }));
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
    bgArea.setAttribute('fill', 'url(#dualBgGrad)');
    this.svg.appendChild(bgArea);

    const bgLine = document.createElementNS(SVG_NS, 'path');
    bgLine.setAttribute('d', lineD);
    bgLine.setAttribute('class', 'elev-line-bg');
    this.svg.appendChild(bgLine);

    const activeGroup = document.createElementNS(SVG_NS, 'g');
    activeGroup.setAttribute('clip-path', 'url(#dualClip)');
    const actArea = document.createElementNS(SVG_NS, 'path');
    actArea.setAttribute('d', areaD);
    actArea.setAttribute('fill', 'url(#dualActGrad)');
    activeGroup.appendChild(actArea);

    const actLine = document.createElementNS(SVG_NS, 'path');
    actLine.setAttribute('d', lineD);
    actLine.setAttribute('class', isElev ? 'elev-line-active' : 'elev-line-active troops-mode');
    activeGroup.appendChild(actLine);
    this.svg.appendChild(activeGroup);

    // 关键里程碑文字注记
    const highlights = isElev
      ? [
          { idx: 23, text: '夹金山 4,114m' },
          { idx: 28, text: '松潘草地 3,550m' },
        ]
      : [
          { idx: 0, text: '出发 8.6万' },
          { idx: 4, text: '湘江骤减至 3万' },
          { idx: 32, text: '抵陕北 7千余' },
          { idx: 34, text: '三军会师 ~7万' },
        ];

    highlights.forEach(({ idx, text }) => {
      const p = this.points[idx];
      if (!p) return;
      const tag = document.createElementNS(SVG_NS, 'text');
      tag.setAttribute('x', idx === 0 ? p.x + 26 : idx === 34 ? p.x - 32 : p.x);
      tag.setAttribute('y', Math.max(8.5, p.y - 4));
      tag.setAttribute('class', 'elev-peak-tag');
      tag.textContent = text;
      this.svg.appendChild(tag);
    });

    this.points.forEach((p) => {
      if (typeof p.stationIdx === 'number') {
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', p.x);
        dot.setAttribute('cy', p.y);
        dot.setAttribute('r', '2.8');
        dot.setAttribute('fill', '#E6CB94');
        dot.setAttribute('stroke', '#090B0F');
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
    this.cursorDot.setAttribute('r', '4.2');
    this.cursorDot.setAttribute('class', 'elev-cursor-dot');
    this.svg.appendChild(this.cursorDot);

    this.clipRect = this.svg.querySelector('#dual-clip-rect');
  }

  setStation(stationIdx, instant = false) {
    this.currentStationIdx = stationIdx;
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
      this.cursorX += (this.targetX - this.cursorX) * 0.16;
      this.cursorY += (this.targetY - this.cursorY) * 0.16;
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
