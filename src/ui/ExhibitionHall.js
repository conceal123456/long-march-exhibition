import QRCode from 'qrcode';
import { EXHIBITION_SECTIONS } from '../data/exhibitionData.js';
import { PANORAMA_SCENES } from '../data/panoramaData.js';
import { STATIONS } from '../data/longMarchData.js';
import { HallMusic } from '../engine/HallMusic.js';
import brushTitle from '../assets/ink/title.webp';
import print from '../assets/longmarch/lithograph_long_march_opt.jpg';
import historicalPhoto from '../assets/longmarch/historical_jiajin_1935.jpg';

export const PUBLIC_HOST_BASE = 'https://conceal123456.github.io/long-march-exhibition/';
export const CUSTOM_QR_STORAGE_KEY = 'lm1934_custom_quiz_url_v3';

const pages = ['序厅', '诗引', '四境全景', '给养', '衣装', '装备', '影像·测验'];
const items = EXHIBITION_SECTIONS.flatMap(section => section.items);
const POEM_LINES = [
  '红军不怕远征难',
  '万水千山只等闲',
  '五岭逶迤腾细浪',
  '乌蒙磅礴走泥丸',
  '金沙水拍云崖暖',
  '大渡桥横铁索寒',
  '更喜岷山千里雪',
  '三军过后尽开颜',
];

/** 计算独立轻量学生扫码答题页 URL（支持自定义局域网覆盖） */
export function getQuizShareUrl() {
  if (typeof window !== 'undefined') {
    try {
      const custom = (localStorage.getItem(CUSTOM_QR_STORAGE_KEY) || '').trim();
      if (/^https?:\/\//i.test(custom)) return custom;
    } catch {
      // ignore
    }
    if (
      /^https?:/i.test(window.location.protocol) &&
      !/^(127\.0\.0\.1|localhost)$/i.test(window.location.hostname)
    ) {
      return new URL('./quiz.html', window.location.href).href;
    }
  }
  return `${PUBLIC_HOST_BASE}quiz.html`;
}

/** 计算独立管理员端排名后台 URL */
export function getAdminShareUrl() {
  if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.protocol)) {
    return new URL('./admin.html?key=1934', window.location.href).href;
  }
  return `${PUBLIC_HOST_BASE}admin.html?key=1934`;
}


const icon = (body) => `<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const arrow = icon('<path d="M2 12h19m-6-6 6 6-6 6"/>');
const play = icon('<path d="M8 5.5 19 12 8 18.5Z" fill="currentColor" stroke="none"/>');
const star = icon('<path d="M12 1 14.8 9H23l-6.6 5 2.5 8-6.9-4.8L5.1 22l2.5-8L1 9h8.2Z" fill="currentColor" stroke="none"/>');
const logo = `<svg viewBox="0 0 56 48" fill="currentColor" aria-hidden="true">
  <path d="M7 39 12 5h2L9 39zM14 6C29-3 35 14 55 4c-7 8-13 9-19 9 5 2 10 1 15 0C35 27 27 10 13 19z"/>
  <path d="m0 45 19-22 5 5 7-8 23 24-23-14 4 7-16-8 3 6-5-1zM8 45l12-7 19 7z"/>
</svg>`;
const sound = icon('<path d="M3 10v4m4.5-8v12M12 2v20m4.5-15v10M21 9v6"/>');
const expand = icon('<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>');
const collapse = icon('<path d="M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3"/>');
const menu = icon('<path d="M2 6h20M2 12h20M2 18h20"/>');
const close = icon('<path d="m5 5 14 14M19 5 5 19"/>');
const pad = i => String(i + 1).padStart(2, '0');

function collection(section, i) {
  const [title, subtitle] = section.title.split(' · ');
  return `<section class="hall-page collection" id="${section.id}" aria-label="${title}">
    <div class="gallery">
      <div class="display-case">
        ${section.items.map((item,j)=>`<button data-item="${i*3+j}" class="specimen" ${j?'inert':''}>
          <img class="halo" src="${item.image}" alt=""/>
          <img class="original" src="${item.image}" alt="${item.name}"/>
          <span>放大查看 ${icon('<circle cx="10" cy="10" r="7"/><path d="m16 16 6 6M6 10h8m-4-4v8"/>')}</span>
        </button>`).join('')}
      </div>
      <div class="gallery-note">
        <header><small>馆藏文物　/　${pad(i)}　${pages[i+3]}</small>
          <h2>${title}</h2>
          <p>${subtitle}</p>
        </header>
        <div class="gallery-stories">${section.items.map((item,j)=>`
          <button data-item="${i*3+j}" class="label-copy" ${j?'inert':''}>
            <strong>${item.name}</strong><span>${item.brief}</span>
            <em>阅读展签 ${arrow}</em>
          </button>`).join('')}</div>
        <nav aria-label="选择${title}展品">
          ${section.items.map((item,j)=>`<button data-object="${j}" aria-label="${item.name}" aria-pressed="${j===0}">
            <img src="${item.image}" alt=""/><span>${pad(i*3+j)}</span>
          </button>`).join('')}
        </nav>
      </div>
    </div>
  </section>`;
}

function cover() {
  return `<section class="hall-page cover" id="ex-hero" aria-label="序厅">
    <div class="landscape" aria-hidden="true"></div>
    <div class="flecks" aria-hidden="true">${Array.from({length:18},(_,i) =>
      `<i style="left:${(i*37+4)%99}%;top:${(i*31+14)%80+10}%;animation-delay:-${i*1.71}s;animation-duration:${10+i%8}s"></i>`).join('')}</div>
    <div class="frontispiece">
      <div class="years">${star}<i></i>1934 <span>—</span> 1936</div>
      <h1><img src="${brushTitle}" alt="铁血长征" draggable="false"/></h1>
      <p>红军不怕远征难，万水千山只等闲。</p>
      <div class="choices">
        <button class="vermillion" data-to="1">开启长卷 ${arrow}</button>
        <button class="watch" data-action="cinema"><span>${play}</span>观看纪录片</button>
      </div>
    </div>
    <nav class="chronology" aria-label="长征大事记">
      ${STATIONS.map((s,i)=>`
        <button class="${i === 0 ? 'selected' : ''}" data-station="${i}" aria-label="${s.date} ${s.name}">
          <time>${s.date}</time>
          <span class="waypoint"><i>${star}</i></span>
          <b>${i===8?'会宁会师':s.name}</b>
        </button>`).join('')}
    </nav>
  </section>`;
}

function poem() {
  return `<section class="hall-page poem" id="ex-poem" aria-label="诗引">
    <header><h2>七律<span>·</span>长征</h2><p>毛泽东　 一九三五年十月</p></header>
    <div class="verses" aria-label="${POEM_LINES.join('，')}">
      ${POEM_LINES.map((line,i)=>`<div aria-hidden="true">${[...line].map((ch,j)=>
        `<span style="--d:${i*7+j};--line:${i}">${ch}</span>`).join('')}</div>`).join('')}
    </div>
    <button data-action="replay">${icon('<path d="M4 11a8 8 0 1 1 2 6M4 5v6h6"/>')}重展诗卷</button>
  </section>`;
}

function vistas() {
  return `<section class="hall-page vistas" id="ex-vr-strip" aria-label="四境全景">
    <div class="spread">
      <header class="spread-head">
        <div><small>360°　全景漫游</small><h2>山河为证</h2></div>
        <p>拖动环视，点击地标，寻找画中的文物。<br>四境均为艺术复原。</p>
      </header>
      <div class="exhibits">
        ${PANORAMA_SCENES.map((s,i)=>`
          <button class="vista" data-vr="${i}" style="--delay:${i*95}ms">
            <img src="${s.texture}" alt=""/>
            <small><b>${s.num}</b>　${s.date}</small>
            <strong>${s.name}</strong>
            <span>${s.location}</span>
            <span class="object-foot">进入全景 ${arrow}</span>
          </button>`).join('')}
      </div>
    </div>
  </section>`;
}

function finale() {
  return `<section class="hall-page finale" id="ex-hub" aria-label="影像与测验">
    <div class="pair">
      <article class="film">
        <img src="${print}" alt="《红军不怕远征难》版画"/>
        <small>六幕纪录片　/　1934 — 1936</small>
        <h2>以影像<br>重走长征</h2>
        <p>跟着一块门板的故事，从于都河走向西北。片长约 2 分 35 秒，可切换男声或女声。</p>
        <button class="vermillion" data-action="cinema">${play} 进入 3D 纪录片</button>
      </article>
      <article>
        <small>课堂互动　/　扫码参与</small>
        <h2>随堂测验</h2>
        <button class="qr-trigger" data-project-qr title="放大二维码"><img id="ex-hub-qr" alt="放大随堂测验二维码"/><span>点击放大</span></button>
        <p>${location.protocol==='file:'?'本地演示可选“现场答题”。扫码使用线上题库。':'从 20 题中随机抽取 5 题，提交后查看成绩和排名。'}</p>
        <button class="vermillion" data-action="quiz">打开测验与排名 ${arrow}</button>
      </article>
    </div>
  </section>`;
}


export class ExhibitionHall {
  constructor(root, actions) {
    this.root = root;
    this.actions = actions;
    this.music = new HallMusic();
    this.page = 0;
    root.innerHTML = `
      <svg width="0" height="0" style="position:absolute" aria-hidden="true">
        <filter id="ink-alpha" color-interpolation-filters="sRGB">
          <feColorMatrix values="0 0 0 0 .065  0 0 0 0 .055  0 0 0 0 .04  -1 0 0 1 0"/>
        </filter>
      </svg>
      <header class="masthead">
        <button class="brand" data-to="0">${logo}<span>红军长征数字展馆<small>LONG MARCH DIGITAL MUSEUM</small></span></button>
        <nav class="directory" aria-label="展馆导航">
          <button data-to="0">序厅</button>
          <button data-to="1">诗引</button>
          <button data-to="2">四境全景</button>
          <div class="collections">
            <button data-action="objects" aria-expanded="false">文物展厅 ${icon('<path d="m5 9 7 7 7-7"/>')}</button>
            <div class="chapters">${EXHIBITION_SECTIONS.map((s,i)=>`<button data-to="${i+3}">${pages[i+3]} · ${s.title.split(' · ')[0]}</button>`).join('')}</div>
          </div>
          <button data-action="sandbox">3D 沙盘</button>
          <button data-to="6">影像·测验</button>
        </nav>
        <div class="utilities">
          <button data-action="sound" aria-label="开启音乐" title="开启音乐" aria-pressed="false">${sound}</button>
          <button data-action="full" title="全屏展示 (F)" aria-label="全屏展示">${expand}</button>
          <button data-action="menu" aria-label="展馆导航" aria-expanded="false">${menu}</button>
        </div>
      </header>
      <main>${cover()}${poem()}${vistas()}${EXHIBITION_SECTIONS.map(collection).join('')}${finale()}</main>
      <footer class="folio">
        <button data-dir="-1">${arrow} 上一卷</button>
        <nav>${pages.map((name,i)=>`<button data-to="${i}">${name}</button>`).join('')}</nav>
        <button data-dir="1"></button>
      </footer>
      <dialog aria-labelledby="reader-heading">
        <button class="dismiss" data-action="close" aria-label="关闭">${close}</button>
        <div class="reader-content"></div>
        <footer><button data-step="-1" aria-label="上一项">${arrow}</button>
        <span></span><button data-step="1" aria-label="下一项">${arrow}</button></footer>
      </dialog>`;
    this.find = selector => root.querySelector(selector);
    this.dialog = this.find('dialog');
    this.sections = [...root.querySelectorAll('.hall-page')];
    this.bind();
  }

  go(index) {
    if (index < 0 || index >= pages.length) return;
    this.page = index;
    this.root.dataset.page = index;
    this.root.classList.toggle('at-cover', index === 0);
    this.sections.forEach((page, i) => {
      page.inert = i !== index;
      page.classList.toggle('current', i === index);
      if (i === index) page.scrollTop = 0;
    });
    this.root.querySelectorAll('[data-to], [data-action="objects"]').forEach(b => {
      const current = b.dataset.action ? index >= 3 && index <= 5 : +b.dataset.to === index && !b.matches('.brand');
      if (current) b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    });
    this.find('[data-dir="1"]').innerHTML = (index === 6 ? '回到序厅' : '下一卷') + arrow;
  }

  read(kind, n) {
    const station = kind === 'station';
    const list = station ? STATIONS : items;
    this.entry = {kind, n};
    const s = list[n];
    const sec = EXHIBITION_SECTIONS[Math.floor(n/3)];
    this.find('.reader-content').innerHTML = `
      <figure><button class="magnify" aria-label="切换局部放大" aria-pressed="false"><img src="${station ? s.photo : s.image}" alt="${s.name}" draggable="false"/><span>＋　放大细节</span></button></figure>
      <article>
        <small>${station ? s.fullDate : s.tag}</small>
        <h2 id="reader-heading">${s.name}</h2>
        <p>${station ? s.summary : s.detail}</p>
        ${station ? `<div class="credit">${s.location}　/　艺术绘景</div>
          ${n===6 ? `<details><summary>历史影像 · 夹金山</summary><img src="${historicalPhoto}" alt="夹金山历史影像"/>《人民画报》1967 年第 10 期</details>` : ''}`
          : `<div class="credit">${s.source}</div><details><summary>展区背景</summary><p>${sec.lead}</p><p>${sec.contrastRed}</p><p>${sec.contrastBlue}</p></details>`}
      </article>`;
    this.find('dialog footer span').textContent = pad(n)+'　/　'+list.length.toString().padStart(2,'0');
    this.find('[data-step="-1"]').disabled = n === 0;
    this.find('[data-step="1"]').disabled = n === list.length-1;
    if (!this.dialog.open) this.dialog.showModal();
    this.find('.reader-content').scrollTop = 0;
    if (station) this.root.querySelectorAll('[data-station]').forEach((b,i)=>b.classList.toggle('selected',i===n));
  }

  step(dir) {
    const {kind,n} = this.entry;
    if (!this.find(`[data-step="${dir}"]`).disabled) this.read(kind,n+dir);
  }

  menu(name, open) {
    this.find(`[data-action="${name}"]`).setAttribute('aria-expanded',open);
    this.root.classList.toggle(name+'-open',open);
  }

  bind() {
    const soundBtn = this.find('[data-action="sound"]');
    const fullBtn = this.find('[data-action="full"]');
    if (!document.fullscreenEnabled) fullBtn.hidden = true;
    document.addEventListener('fullscreenchange',()=>{
      fullBtn.innerHTML = document.fullscreenElement ? collapse : expand;
      fullBtn.ariaLabel = fullBtn.title = document.fullscreenElement ? '退出全屏 (F)' : '全屏展示 (F)';
    });
    const inspect = (button,e)=>{
      const box=button.getBoundingClientRect();
      const x=e.clientX ? (e.clientX-box.left)/box.width : .5;
      const y=e.clientY ? (e.clientY-box.top)/box.height : .5;
      button.querySelector('img').style.transformOrigin=(x*100)+'% '+(y*100)+'%';
    };
    this.dialog.addEventListener('pointermove',e=>{
      const button=e.target.closest('.magnify[aria-pressed="true"]');
      if(button) inspect(button,e);
    });
    this.root.addEventListener('click', e=>{
      const b = e.target.closest('button');
      const d = b?.dataset || {};
      if(b?.matches('.magnify')) {
        const zoom=b.ariaPressed!=='true';
        b.ariaPressed=String(zoom);
        b.querySelector('span').textContent=zoom?'−　还原全图':'＋　放大细节';
        inspect(b,e);
      }
      if (d.action !== 'objects') this.menu('objects',false);
      if (!['objects','menu'].includes(d.action)) this.menu('menu',false);
      if (e.target === this.dialog || d.action === 'close') this.dialog.close();
      if ('step' in d) this.step(+d.step);
      if ('to' in d) this.go(+d.to);
      if ('dir' in d) this.go((this.page+Number(d.dir))%pages.length);
      if ('station' in d) this.read('station',+d.station);
      if ('object' in d) {
        const gallery = b.closest('.gallery');
        gallery.querySelectorAll('[data-object]').forEach(btn=>btn.ariaPressed=String(btn===b));
        gallery.querySelectorAll('[data-item]').forEach(btn=>btn.inert=+btn.dataset.item%3!==+d.object);
      }
      if ('item' in d) this.read('item',+d.item);
      if ('vr' in d) this.actions.onOpenVr(+d.vr);
      switch(d.action) {
        case 'objects': case 'menu': this.menu(d.action,b.getAttribute('aria-expanded')!=='true'); break;
        case 'sandbox': this.actions.onOpenSandbox(); break;
        case 'cinema': this.actions.onLaunchCinema(); break;
        case 'quiz': this.actions.onOpenQuiz(); break;
        case 'full':
          if (document.fullscreenElement) document.exitFullscreen();
          else document.documentElement.requestFullscreen?.().catch(()=>{});
          break;
        case 'sound':
          this.music.toggle();
          soundBtn.ariaPressed = String(this.music.enabled);
          soundBtn.ariaLabel = soundBtn.title = this.music.enabled ? '关闭音乐' : '开启音乐';
          break;
        case 'replay':
          this.find('.verses').getAnimations({subtree:true}).forEach(a=>{a.currentTime=0;a.play()});
          break;
      }
    });
    window.addEventListener('keydown',e=>{
      if (!this.root.classList.contains('active') || e.altKey || e.metaKey || e.ctrlKey) return;
      const dir = ['ArrowRight','PageDown'].includes(e.key) ? 1 : ['ArrowLeft','PageUp'].includes(e.key) ? -1 : 0;
      if (this.dialog.open) {
        if (dir) {e.preventDefault(); this.step(dir)}
        return;
      }
      if (e.key==='Escape') {this.menu('objects',false);this.menu('menu',false)}
      if (e.code==='KeyF' && !fullBtn.hidden) fullBtn.click();
      if (dir || ['Home','End'].includes(e.key) || (e.code==='Space' && !e.target.closest('button'))) {
        e.preventDefault();
        this.menu('objects',false);
        this.menu('menu',false);
        this.go(e.key==='Home'?0:e.key==='End'?6:this.page+(dir||1));
      }
    });
    let until=0;
    const main = this.find('main');
    main.addEventListener('wheel',e=>{
      const page=this.sections[this.page];
      if (e.ctrlKey || e.target.closest('.chronology') || page.scrollHeight>page.clientHeight+1) return;
      const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if (Math.abs(delta)<4 || performance.now()<until) return;
      this.go(this.page+Math.sign(delta));
      until=performance.now()+750;
    },{passive:true});
    let start;
    main.addEventListener('pointerdown',e=>{
      start = e.target.closest('button,.chronology') ? null : e;
    });
    main.addEventListener('pointerup',e=>{
      if (!start) return;
      const dx=start.clientX-e.clientX;
      if (Math.abs(dx)>65 && Math.abs(dx)>Math.abs(start.clientY-e.clientY)*1.6) this.go(this.page+Math.sign(dx));
      start=null;
    });
  }

  show() {
    this.root.classList.add('active');
    this.root.setAttribute('aria-hidden','false');
    this.go(this.page);
    this._renderQr();
    this.music.resume();
  }

  hide() {
    this.dialog.close();
    this.root.classList.remove('active');
    this.root.setAttribute('aria-hidden','true');
    this.music.pause();
  }

  _renderQr() {
    const imgEl = this.root.querySelector('#ex-hub-qr');
    if (!imgEl) return;
    QRCode.toDataURL(getQuizShareUrl(), {
      width: 960,
      margin: 4,
      color: { dark: '#1b1713', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        imgEl.src = url;
      })
      .catch(() => {});
  }

}
