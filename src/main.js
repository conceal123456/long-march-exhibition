import './styles/cinema.css';
import './styles/immersive-3d.css';
import './styles/refinement.css';
import './styles/ink-scroll.css';
import './styles/projection.css';
import './styles/classroom.css';
import {FilmGraphics} from './engine/FilmGraphics.js';
import originalScore from './assets/audio/passage.mp3';
import { storyboardFor } from './data/storyboard.js';
import { STATIONS, DUAL_PROFILE } from './data/longMarchData.js';
import { CinemaStage } from './engine/CinemaStage.js';
import { AudioDirector } from './engine/AudioDirector.js';
import { DualChart } from './ui/DualChart.js';
import { VisualTheaters } from './ui/VisualTheaters.js';
import { ExhibitionHall } from './ui/ExhibitionHall.js';
import { QuizTheater } from './ui/QuizTheater.js';
import { PanoramaTheater } from './engine/PanoramaTheater.js';
import { SandboxWorkbench } from './ui/SandboxWorkbench.js';
import './styles/paper.css';

document.addEventListener('DOMContentLoaded', () => {
  // Project the exact QR already rendered by the current view (including LAN overrides).
  const qrDialog = document.getElementById('project-qr');
  document.addEventListener('click', (event) => {
    const source = event.target.closest('[data-project-qr]')?.querySelector('img');
    if (!source?.naturalWidth) return;
    qrDialog.querySelector('img').src = source.src;
    qrDialog.showModal();
  });
  qrDialog.addEventListener('keydown', event => event.stopPropagation());
  const cinemaAppEl = document.getElementById('cinema-app');
  const exhibitionEl = document.getElementById('exhibition-hall');
  const quizEl = document.getElementById('quiz-stage');
  const vrEl = document.getElementById('vr-stage');
  const sandboxEl = document.getElementById('sandbox-workbench');

  // 延迟初始化 WebGL 3D 沙盘：手机扫码进入 ?mode=quiz 或浏览静态展厅时不占用 GPU 资源
  let stage = null;
  function ensureStage() {
    if (!stage) {
      stage = new CinemaStage(
        document.getElementById('cinema-canvas'),
        document.getElementById('callout-layer')
      );
    }
    return stage;
  }

  let female = false;
  let STORYBOARD = storyboardFor();
  const voiceButton = document.getElementById('btn-voice');
  voiceButton.addEventListener('click', () => {
    female = !female;
    STORYBOARD = storyboardFor(female);
    voiceButton.textContent = female ? '旁白·女声' : '旁白·男声';
    voiceButton.setAttribute('aria-pressed', String(female));
    if (!started) return;
    const ch = STORYBOARD[chapterIdx];
    // Keep the camera, score and elapsed time stable across a narrator change.
    if (playing && chapterElapsed < ch.voiceDuration) {
      audio.playVoice(ch.audio);
    } else {
      audio.voiceAudio.pause();
      audio.voiceAudio.src = ch.audio;
    }
    audio.voiceAudio.currentTime = Math.min(chapterElapsed, ch.voiceDuration);
    graphics.lastShot = null;
  });
  const audio = new AudioDirector();
  const graphics = new FilmGraphics(cinemaAppEl);
  const score = new Audio(originalScore);
  score.volume = .78;
  const before = STORYBOARD.map((_,n)=>STORYBOARD.slice(0,n).reduce((a,c)=>a+c.duration,0));
  let showCharts = false;
  let hideTimer;
  function revealControls() {
    cinemaAppEl.classList.remove('quiet');
    clearTimeout(hideTimer);
    if (playing) hideTimer=setTimeout(()=>{
      if(playing && !drawerOpen && !cinemaAppEl.querySelector('.letterbox-bottom:hover,.letterbox-top:hover'))
        cinemaAppEl.classList.add('quiet');
    },2300);
  }
  cinemaAppEl.addEventListener('pointermove',revealControls);
  cinemaAppEl.addEventListener('pointerdown',revealControls);
  cinemaAppEl.addEventListener('focusin',revealControls);
  function syncScore() {
    if(window.__CUSTOM_BGM_URL__) return;
    const time=before[chapterIdx]+chapterElapsed;
    if(Math.abs(score.currentTime-time)>.32) score.currentTime=time;
    if(playing && score.paused) score.play().catch(()=>{});
    if(!playing) score.pause();
  }
  const theaters = new VisualTheaters(document.getElementById('visual-theater-root'), {
    onOpenQuiz: () => enterQuizView(),
  });

  const paintingLayer = document.getElementById('cinema-painting-layer');
  const paintingImgA = document.getElementById('painting-img-a');
  const paintingImgB = document.getElementById('painting-img-b');

  let viewMode = 'exhibition'; // 'exhibition' | 'cinema' | 'quiz'
  let started = false;
  let playing = false;
  let chapterIdx = 0;
  let chapterElapsed = 0;
  let activeSegIdx = -1;
  let lastFrameTs = performance.now();
  let drawerOpen = false;
  let inFreeTerrain = false;
  let inPaintingLayer = false;
  let currentSubtitleText = '';

  const curtain = document.getElementById('title-curtain');
  const btnPlayFilm = document.getElementById('btn-play-film');
  const btnExploreEntry = document.getElementById('btn-explore-entry');
  const btnBackExhibition = document.getElementById('btn-back-exhibition');
  const lbChapterIndicator = document.getElementById('lb-chapter-indicator');
  const lbChapters = document.getElementById('lb-chapters');
  const scrubber = document.getElementById('film-scrubber');
  const scrubberFill = document.getElementById('film-scrubber-fill');

  const filmTitleCard = document.getElementById('film-title-card');
  const ftcDate = document.getElementById('ftc-date');
  const ftcTitle = document.getElementById('ftc-title');
  const ftcCaption = document.getElementById('ftc-caption');

  const subtitleScrim = document.getElementById('subtitle-scrim');
  const subtitleWrap = document.getElementById('subtitle-wrap');
  const subtitleText = document.getElementById('subtitle-text');
  const pauseBadge = document.getElementById('pause-badge');

  const btnTogglePlay = document.getElementById('btn-toggle-play');
  const btnPrevCh = document.getElementById('btn-prev-ch');
  const btnNextCh = document.getElementById('btn-next-ch');
  const btnMute = document.getElementById('btn-mute');
  const btnArchive = document.getElementById('btn-archive');
  const btnOpenVr = document.getElementById('btn-open-vr');
  const btnOpenQuiz = document.getElementById('btn-open-quiz');
  const btnFullscreen = document.getElementById('btn-fullscreen');

  const archiveDrawer = document.getElementById('archive-drawer');
  const btnCloseArchive = document.getElementById('btn-close-archive');
  const btnFreeTerrain = document.getElementById('btn-free-terrain');
  const adTabElev = document.getElementById('ad-tab-elev');
  const adTabTroops = document.getElementById('ad-tab-troops');

  const dualChart = new DualChart(
    document.getElementById('archive-dual-svg'),
    DUAL_PROFILE,
    STATIONS,
    (stationIdx) => {
      const found = STORYBOARD.findIndex((c) => c.stationIdx >= stationIdx);
      loadChapter(found >= 0 ? found : STORYBOARD.length - 1, playing, 0);
    }
  );

  const exhibition = new ExhibitionHall(exhibitionEl, {
    onLaunchCinema: () => enterCinemaView(0, true, 0, false),
    onOpenQuiz: () => enterQuizView(),
    onOpenVr: (sceneIdx = 0) => enterVrView(sceneIdx, false),
    onOpenSandbox: () => enterSandboxView(false),
  });

  const quiz = new QuizTheater(quizEl, {
    onBackToExhibition: () => enterExhibitionView(),
    onLaunchCinema: () => enterCinemaView(0, true, 0, false),
  });

  const vrTheater = new PanoramaTheater(vrEl, {
    onBackToExhibition: () => enterExhibitionView(),
    onLaunchCinema: () => enterCinemaView(0, true, 0, false),
    onOpenSandbox: () => enterSandboxView(false),
    onOpenQuiz: () => enterQuizView(),
  });

  const sandbox = new SandboxWorkbench(sandboxEl, {
    getStage: () => ensureStage(),
    onBackToExhibition: () => enterExhibitionView(),
    onLaunchCinema: () => enterCinemaView(0, true, 0, false),
    onOpenVr: (sceneIdx = 0) => enterVrView(sceneIdx, false),
    onOpenQuiz: () => enterQuizView(),
  });

  // =========================================================================
  // 五幕视图切换：静态实物展厅 <-> 360° VR实景 <-> 3D沙盘推演台 <-> 2.39:1交互纪录片 <-> 实时排行测验
  // =========================================================================
  function clearBodyViewClasses() {
    score.pause();
    theaters.hide();
    audio.pauseAll();
    if(stage) {
      stage.autoOrbitEnabled=true;
      stage.sandtable.standard.visible=false;
      stage.setSandboxOptions({showCallouts:true,layers:{tactics:true,borders:true}});
    }
    cinemaAppEl.classList.remove('quiet','show-chart','studying');
    document.body.classList.remove('view-exhibition', 'view-cinema', 'view-quiz', 'view-vr', 'view-sandbox');
  }

  function enterExhibitionView() {
    viewMode = 'exhibition';
    if (playing) {
      playing = false;
      audio.pauseAll();
    }
    setArchiveOpen(false);
    clearBodyViewClasses();
    document.body.classList.add('view-exhibition');
    cinemaAppEl.classList.remove('active');
    cinemaAppEl.setAttribute('aria-hidden', 'true');
    if (stage) stage.enterPaintingMode(); // 暂停 WebGL 渲染节省算力
    sandbox.hide();
    vrTheater.hide();
    quiz.hide();
    exhibition.show();
  }

  function enterQuizView() {
    viewMode = 'quiz';
    if (playing) {
      playing = false;
      audio.pauseAll();
    }
    setArchiveOpen(false);
    clearBodyViewClasses();
    document.body.classList.add('view-quiz');
    cinemaAppEl.classList.remove('active');
    cinemaAppEl.setAttribute('aria-hidden', 'true');
    if (stage) stage.enterPaintingMode();
    sandbox.hide();
    vrTheater.hide();
    exhibition.hide();
    quiz.show();
  }

  function enterVrView(sceneIdx = 0, instant = false) {
    viewMode = 'vr';
    if (playing) {
      playing = false;
      audio.pauseAll();
    }
    setArchiveOpen(false);
    clearBodyViewClasses();
    document.body.classList.add('view-vr');
    cinemaAppEl.classList.remove('active');
    cinemaAppEl.setAttribute('aria-hidden', 'true');
    if (stage) stage.enterPaintingMode();
    sandbox.hide();
    exhibition.hide();
    quiz.hide();
    vrTheater.show(sceneIdx, instant);
  }

  function enterSandboxView(immediate = false) {
    viewMode = 'sandbox';
    if (playing) {
      playing = false;
      audio.pauseAll();
    }
    setArchiveOpen(false);
    clearBodyViewClasses();
    document.body.classList.add('view-sandbox');
    exhibition.hide();
    quiz.hide();
    vrTheater.hide();
    cinemaAppEl.classList.add('active');
    cinemaAppEl.setAttribute('aria-hidden', 'false');
    curtain.classList.add('hidden');
    hidePaintingLayer();
    theaters.hide();
    ensureStage();
    window.dispatchEvent(new Event('resize'));
    sandbox.show(immediate);
  }

  function enterCinemaView(startIdx = 0, playAudio = true, startOffset = 0, immediateCamera = false, showIntroOnly = false) {
    viewMode = 'cinema';
    clearBodyViewClasses();
    document.body.classList.add('view-cinema');
    exhibition.hide();
    quiz.hide();
    vrTheater.hide();
    sandbox.hide();
    cinemaAppEl.classList.add('active');
    cinemaAppEl.setAttribute('aria-hidden', 'false');

    showCharts=false;
    document.getElementById('btn-charts').ariaPressed='false';
    const stg = ensureStage();
    // 触发一次尺寸同步，确保由隐藏切出后 WebGL 画布尺寸精确匹配视口
    window.dispatchEvent(new Event('resize'));

    if (showIntroOnly) {
      started = false;
      curtain.classList.remove('hidden');
      hidePaintingLayer();
      stg.enterIntro();
      return;
    }

    beginScreening(startIdx, playAudio, startOffset, immediateCamera);
  }

  // =========================================================================
  // L2 电影实景油画画幅切换与推镜（支持单章多段图文/3D 轮换）
  // =========================================================================
  function showPaintingLayer(srcA, srcB = null, objPos = 'center center') {
    inPaintingLayer = true;
    ensureStage().enterPaintingMode();
    if (paintingImgA.src !== srcA) {
      paintingImgA.src=srcA;
      paintingImgA.animate([{opacity:.08},{opacity:1}],{duration:650,easing:'ease-out'});
    }
    paintingImgA.style.objectPosition = objPos;
    if (srcB) {
      if (paintingImgB.src !== srcB) paintingImgB.src = srcB;
      paintingImgB.style.objectPosition = objPos;
      paintingImgB.style.display = 'block';
    } else {
      paintingImgB.style.opacity = '0';
      paintingImgB.style.display = 'none';
    }
    paintingLayer.classList.add('visible');
    paintingLayer.setAttribute('aria-hidden', 'false');
  }

  function updatePaintingMotion(progress, crossfadeMix = 0) {
    if (!inPaintingLayer) return;
    const shots=STORYBOARD[chapterIdx].segments;
    const local=(chapterElapsed-shots[activeSegIdx].t0)/((shots[activeSegIdx+1]?.t0??STORYBOARD[chapterIdx].duration)-shots[activeSegIdx].t0);
    const scale=1.018+((chapterIdx+activeSegIdx)%2?1-local:local)*.096;
    const shiftY=.18;
    const tf = `scale(${scale.toFixed(4)}) translate3d(0, ${shiftY.toFixed(2)}%, 0)`;
    paintingImgA.style.transform = tf;
    if (paintingImgB.style.display !== 'none') {
      paintingImgB.style.transform = tf;
      paintingImgB.style.opacity = Math.max(0, Math.min(1, crossfadeMix)).toFixed(3);
    }
  }

  function hidePaintingLayer() {
    inPaintingLayer = false;
    paintingLayer.classList.remove('visible');
    paintingLayer.setAttribute('aria-hidden', 'true');
  }

  /** 字幕统一出口：换句时只做一次轻柔上浮，避免整段文字频闪。 */
  function setSubtitle(cue) {
    if (!cue || !cue.text) {
      currentSubtitleText = '';
      subtitleWrap.classList.remove('visible');
      subtitleScrim.classList.remove('visible');
      subtitleText.classList.remove('cue-in');
      return;
    }

    if (cue.text !== currentSubtitleText) {
      currentSubtitleText = cue.text;
      subtitleText.textContent = cue.text;
      subtitleText.classList.remove('cue-in');
      // 强制回流，让同一句连续显示时不会重复播放动画
      void subtitleText.offsetWidth;
      subtitleText.classList.add('cue-in');
    }
    subtitleWrap.classList.add('visible');
    subtitleScrim.classList.add('visible');
  }

  function getActiveSegmentIdx(ch, elapsedSec) {
    let idx = 0;
    for (let i = 0; i < ch.segments.length; i++) {
      if (elapsedSec >= ch.segments[i].t0) idx = i;
    }
    return idx;
  }

  function applySegmentVisual(ch, segIdx, immediate = false) {
    if (inFreeTerrain) return;
    activeSegIdx = segIdx;
    const seg = ch.segments[segIdx];
    const stg = ensureStage();

    if (seg.mode === 'terrain') {
      hidePaintingLayer();
      stg.setSandboxOptions({showCallouts:showCharts,autoOrbit:false,layers:{borders:showCharts,tactics:showCharts}});
      stg.enterTerrain(ch.stationIdx,seg.preset,false,false,true);
      stg.controls.enabled=false;
    } else {
      showPaintingLayer(seg.imgA, seg.imgB || null, seg.objPos || 'center center');
    }
  }

  const chButtons = STORYBOARD.map((ch, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lb-ch-btn';
    btn.textContent = `${ch.cnNum} · ${ch.navLabel || ch.title.split(' · ')[0]}`;
    btn.addEventListener('click', () => {
      if (!started) beginScreening(idx, true);
      else loadChapter(idx, true, 0);
    });
    lbChapters.appendChild(btn);
    return btn;
  });

  function updateArchiveDrawer(ch) {
    const st = STATIONS[ch.stationIdx];
    const vs = st.vs;
    document.getElementById('ad-kicker').textContent = `${ch.cnNum} · ${st.fullDate} · ${st.location}`;
    document.getElementById('ad-title').textContent = st.name;

    const extra = archiveDrawer.querySelector('.ad-extra');
    extra.open = false;
    extra.hidden = ch.stationIdx >= 5;
    const total = vs.redForce + vs.blueForce;
    const redPct = Math.max(8, Math.min(55, (vs.redForce / total) * 100));
    document.getElementById('ad-bar-red').style.width = `${redPct.toFixed(1)}%`;
    document.getElementById('ad-bar-blue').style.width = `${(100 - redPct).toFixed(1)}%`;
    document.getElementById('ad-red-num').textContent = `红军　${vs.redText}`;
    document.getElementById('ad-blue-num').textContent = `对方　${vs.blueText}`;
    document.getElementById('ad-ratio').textContent = `兵力对比 ${vs.ratio}`;

    document.getElementById('ad-equip-red').textContent = vs.redEquip;
    document.getElementById('ad-equip-blue').textContent = vs.blueEquip;
    document.getElementById('ad-supply-red').textContent = vs.redSupply;
    document.getElementById('ad-supply-blue').textContent = vs.blueSupply;

    document.getElementById('ad-summary').textContent = st.summary;
    document.getElementById('ad-diary').textContent = st.diary.replace(/[“”]/g,'');
    document.getElementById('ad-diary-src').textContent = '情境描写，供参观时想象当时的场景。';

    dualChart.setStation(ch.stationIdx, true);
  }

  function applyTheaterForChapter(ch, elapsedSec) {
    if (!showCharts) return;
    if (inFreeTerrain || drawerOpen) {
      theaters.hide();
      return;
    }

    const p = Math.min(1, elapsedSec / ch.duration);

    if (ch.theater === 'yudu') {
      theaters.showYuduDeparture();
    } else if (ch.theater === 'xiangjiang') {
      theaters.showXiangjiangIsotype();
      const start = ch.subtitles[4].t0;
      const attrP = (elapsedSec - start) / (ch.voiceDuration - start);
      theaters.updateXiangjiangAttrition(attrP);
    } else if (ch.theater === 'chishui') {
      theaters.showChishuiSchematic();
      theaters.updateChishuiProgress(p);
    } else if (ch.theater === 'luding') {
      const paintT0 = ch.segments.find((s) => s.mode === 'painting')?.t0 ?? 5.0;
      if (elapsedSec >= paintT0) {
        theaters.showLudingBlueprint();
        const start = ch.subtitles[4].t0;
        const assP = (elapsedSec - start) / (ch.subtitles[6].t0 - start);
        theaters.updateLudingAssault(assP);
      } else {
        theaters.hide();
      }
    } else if (ch.theater === 'jiajin') {
      const paintT0 = ch.segments.find((s) => s.mode === 'painting')?.t0 ?? 3.2;
      if (elapsedSec >= paintT0) {
        theaters.showJiajinPhysiology();
        theaters.updateJiajinProgress(p);
      } else {
        theaters.hide();
      }
    } else if (ch.theater === 'huining') {
      const paintT0 = ch.segments.find((s) => s.mode === 'painting')?.t0 ?? 11.6;
      if (elapsedSec >= paintT0) {
        theaters.showEpilogueSummary();
      } else {
        theaters.showHuiningConvergence();
      }
    } else {
      theaters.hide();
    }
  }

  function loadChapter(idx, autoPlayAudio = true, startOffsetSec = 0, immediateCamera = false) {
    chapterIdx = Math.max(0, Math.min(STORYBOARD.length - 1, idx));
    const ch = STORYBOARD[chapterIdx];
    chapterElapsed = startOffsetSec;
    inFreeTerrain = false;
    activeSegIdx = -1;
    btnFreeTerrain.textContent = '自由旋转查看三维地形';

    document.body.classList.add('playing-film');
    lbChapterIndicator.innerHTML = `<span>${ch.cnNum}</span>${ch.title} · ${ch.dateCn}`;
    chButtons.forEach((b, i) => b.classList.toggle('active', i === chapterIdx));

    ftcTitle.textContent=ch.title.split(' · ')[0];
    ftcDate.textContent='第'+ch.cnNum+'幕　·　'+ch.dateCn;
    if (startOffsetSec <= ch.titleShow[1]) filmTitleCard.animate([{opacity:0,translate:'-16px 0'},{opacity:1,translate:'0 0'}],{duration:1050,easing:'ease-out'});
    ftcCaption.textContent = ch.caption;

    updateArchiveDrawer(ch);
    applyTheaterForChapter(ch, startOffsetSec);

    const segIdx = getActiveSegmentIdx(ch, startOffsetSec);
    applySegmentVisual(ch, segIdx, immediateCamera);

    // 同步刷新首帧标题卡、单行字幕与油画推镜
    const pInit = Math.min(1, startOffsetSec / ch.duration);
    if (inPaintingLayer) {
      const seg = ch.segments[segIdx];
      const mix = seg?.imgB
        ? Math.max(0, Math.min(1, (pInit - seg.crossfadeStart) / (seg.crossfadeEnd - seg.crossfadeStart)))
        : 0;
      updatePaintingMotion(pInit, mix);
    }
    const [t0, t1] = ch.titleShow;
    filmTitleCard.classList.toggle('visible', !inFreeTerrain && startOffsetSec >= t0 && startOffsetSec <= t1);
    const activeCue = ch.subtitles.find((s) => startOffsetSec >= s.t0 && startOffsetSec <= s.t1);
    setSubtitle(activeCue || null);

    audio.setMood(ch.mood);
    graphics.lastShot=null;
    if(stage) stage.sandtable.standard.visible=false;
    playing=autoPlayAudio;
    syncScore();
    updatePlayUI();
    if (autoPlayAudio) {
      audio.playSubHit();
      audio.playVoice(ch.audio);
      if (startOffsetSec > 0) audio.voiceAudio.currentTime = startOffsetSec;
    } else {
      audio.pauseAll();
      audio.voiceAudio.src=ch.audio;
      audio.voiceAudio.currentTime=Math.min(startOffsetSec,ch.voiceDuration);
    }
  }

  function beginScreening(startIdx = 0, playAudio = true, startOffset = 0, immediateCamera = false) {
    started = true;
    curtain.classList.add('hidden');
    if (playAudio) {
      audio.startSoundscape(window.__CUSTOM_BGM_URL__ || null);
    }
    loadChapter(startIdx, playAudio, startOffset, immediateCamera);
  }

  function togglePlayPause() {
    if (viewMode !== 'cinema') return;
    if (!started) {
      beginScreening(0, true);
      return;
    }
    playing = !playing;
    if (playing) audio.resumeAll();
    else audio.pauseAll();
    updatePlayUI();
  }

  function updatePlayUI() {
    syncScore();
    revealControls();
    btnTogglePlay.textContent = playing ? '⏸ 暂停' : '▶ 播放';
    pauseBadge.classList.toggle('visible', viewMode === 'cinema' && started && !playing && !drawerOpen);
  }

  function setArchiveOpen(open) {
    drawerOpen = open;
    cinemaAppEl.classList.toggle('studying',open);
    archiveDrawer.classList.toggle('open', open);
    btnArchive.classList.toggle('active', open);
    if (!open && inFreeTerrain && viewMode==='cinema') {
      inFreeTerrain = false;
      loadChapter(chapterIdx,false,chapterElapsed,true);
    }
    if (open) {
      theaters.hide();
      if (playing) {
        playing = false;
        audio.pauseAll();
      }
    } else if (started && viewMode === 'cinema') {
      applyTheaterForChapter(STORYBOARD[chapterIdx], chapterElapsed);
    }
    updatePlayUI();
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  const totalFilmSec = STORYBOARD.reduce((acc, c) => acc + c.duration, 0);

  function directorTick(now) {
    requestAnimationFrame(directorTick);
    const dt = Math.min((now - lastFrameTs) / 1000, 0.1);
    lastFrameTs = now;

    if (viewMode !== 'cinema' || !started) return;

    const ch = STORYBOARD[chapterIdx];
    if (playing) {
      const vt = audio.getCurrentVoiceTime();
      if (!audio.voiceAudio.paused && vt > 0.05 && vt < ch.voiceDuration) {
        chapterElapsed = Math.max(chapterElapsed, vt);
      } else {
        chapterElapsed += dt;
      }

      if (chapterElapsed >= ch.duration) {
        if (chapterIdx < STORYBOARD.length - 1) {
          loadChapter(chapterIdx + 1, true, 0);
          return;
        } else {
          // 全部 6 章放映结束，自动平滑引导至随堂扫码测验页！
          playing = false;
          updatePlayUI();
          enterQuizView();
          return;
        }
      }
    }

    const p = Math.min(1, chapterElapsed / ch.duration);

    // 单章多段图文 / 3D 沙盘自动轮换
    const segIdx = getActiveSegmentIdx(ch, chapterElapsed);
    if (!inFreeTerrain && segIdx !== activeSegIdx) {
      applySegmentVisual(ch, segIdx, false);
    }

    if (inPaintingLayer) {
      const seg = ch.segments[segIdx];
      const mix = seg?.imgB
        ? Math.max(0, Math.min(1, (p - seg.crossfadeStart) / (seg.crossfadeEnd - seg.crossfadeStart)))
        : 0;
      updatePaintingMotion(p, mix);
    }

    if (!inFreeTerrain && !drawerOpen) graphics.frame(ch,segIdx,chapterElapsed,chapterIdx,stage,playing);
    if (playing && Math.abs(score.currentTime-(before[chapterIdx]+chapterElapsed))>.65) syncScore();
    applyTheaterForChapter(ch, chapterElapsed);

    let elapsedBefore = 0;
    for (let i = 0; i < chapterIdx; i++) elapsedBefore += STORYBOARD[i].duration;
    scrubberFill.style.width = `${Math.min(100, ((elapsedBefore + chapterElapsed) / totalFilmSec) * 100).toFixed(2)}%`;

    const activeCue = ch.subtitles.find((s) => chapterElapsed >= s.t0 && chapterElapsed <= s.t1);
    setSubtitle(activeCue || null);

    const [t0, t1] = ch.titleShow;
    const showTitle = !inFreeTerrain && chapterElapsed >= t0 && chapterElapsed <= t1;
    filmTitleCard.classList.toggle('visible', showTitle);
  }
  requestAnimationFrame(directorTick);

  // 影院控制事件绑定
  btnPlayFilm.addEventListener('click', () => beginScreening(0, true, 0));
  btnExploreEntry.addEventListener('click', () => {
    beginScreening(1, false, 14.0, true);
    playing = false;
    updatePlayUI();
    setArchiveOpen(true);
  });
  btnBackExhibition.addEventListener('click', () => enterExhibitionView());
  btnOpenQuiz.addEventListener('click', () => enterQuizView());

  btnTogglePlay.addEventListener('click', togglePlayPause);
  btnPrevCh.addEventListener('click', () => {
    if (!started) beginScreening(0, true, 0);
    else loadChapter(Math.max(0, chapterIdx - 1), playing, 0);
  });
  btnNextCh.addEventListener('click', () => {
    if (!started) beginScreening(0, true, 0);
    else loadChapter((chapterIdx + 1) % STORYBOARD.length, playing, 0);
  });
  btnMute.addEventListener('click', () => {
    const muted = audio.toggleMute();
    score.muted=muted;
    btnMute.textContent = muted ? '取消静音' : '音效';
  });
  const chartsButton=document.getElementById('btn-charts');
  chartsButton.addEventListener('click',()=>{
    showCharts=!showCharts;
    chartsButton.ariaPressed=String(showCharts);
    cinemaAppEl.classList.toggle('show-chart',showCharts);
    if(!showCharts) theaters.hide();
    ensureStage().setSandboxOptions({showCallouts:showCharts,layers:{borders:showCharts,tactics:showCharts}});
  });
  btnArchive.addEventListener('click', () => setArchiveOpen(!drawerOpen));
  btnOpenVr?.addEventListener('click', () => enterVrView(0, false));
  btnCloseArchive.addEventListener('click', () => setArchiveOpen(false));
  btnFullscreen.addEventListener('click', toggleFullscreen);

  btnFreeTerrain.addEventListener('click', () => {
    inFreeTerrain = !inFreeTerrain;
    if (inFreeTerrain) {
      hidePaintingLayer();
      theaters.hide();
      ensureStage().setSandboxOptions({showCallouts:true,autoOrbit:true,layers:{borders:true,tactics:true}});
      ensureStage().enterTerrain(STORYBOARD[chapterIdx].stationIdx, null, true, false);
      btnFreeTerrain.textContent = '返回当前章节纪录片画面';
      filmTitleCard.classList.remove('visible');
    } else {
      loadChapter(chapterIdx, false, chapterElapsed);
    }
  });

  adTabElev.addEventListener('click', () => {
    adTabElev.classList.add('active');
    adTabTroops.classList.remove('active');
    dualChart.setMode('elevation');
  });
  adTabTroops.addEventListener('click', () => {
    adTabTroops.classList.add('active');
    adTabElev.classList.remove('active');
    dualChart.setMode('troops');
  });

  scrubber.addEventListener('click', (e) => {
    const rect = scrubber.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = pct * totalFilmSec;
    let acc = 0;
    for (let i = 0; i < STORYBOARD.length; i++) {
      if (targetSec <= acc + STORYBOARD[i].duration || i === STORYBOARD.length - 1) {
        const localOffset = Math.max(0, targetSec - acc);
        if (!started) beginScreening(i, false, localOffset);
        else loadChapter(i, playing, localOffset);
        break;
      }
      acc += STORYBOARD[i].duration;
    }
  });

  window.addEventListener('keydown', (e) => {
    if (viewMode !== 'cinema') return;
    revealControls();
    if(e.code==='KeyG') {chartsButton.click();return}
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlayPause();
    } else if (e.code === 'ArrowRight' || e.code === 'PageDown') {
      e.preventDefault();
      if (!started) beginScreening(0, true, 0);
      else loadChapter((chapterIdx + 1) % STORYBOARD.length, playing, 0);
    } else if (e.code === 'ArrowLeft' || e.code === 'PageUp') {
      e.preventDefault();
      if (!started) beginScreening(0, true, 0);
      else loadChapter(Math.max(0, chapterIdx - 1), playing, 0);
    } else if (e.key >= '1' && e.key <= '6') {
      e.preventDefault();
      const idx = Number(e.key) - 1;
      if (!started) beginScreening(idx, false, 0);
      else loadChapter(idx, playing, 0);
    } else if (e.key === 'd' || e.key === 'D' || e.code === 'Tab') {
      e.preventDefault();
      setArchiveOpen(!drawerOpen);
    } else if (e.key === 'q' || e.key === 'Q') {
      e.preventDefault();
      enterQuizView();
    } else if (e.key === 'v' || e.key === 'V') {
      e.preventDefault();
      enterVrView(0, false);
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      btnMute.click();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      toggleFullscreen();
    } else if (e.key === 'Escape' && drawerOpen) {
      setArchiveOpen(false);
    }
  });

  // =========================================================================
  // URL 深链路由：
  // - 默认进入静态数字实物展厅 (#exhibition-hall)
  // - ?mode=quiz 或 #quiz：手机扫码直达随机 5 题轻量测验页（零 WebGL 开销）
  // - ?mode=opening：进入 3D 沙盘片头幕布
  // - ?ch=1..6&t=<sec>[&drawer=1]：直达纪录片指定章节精确秒数
  // =========================================================================
  const params = new URLSearchParams(window.location.search);
  const qMode = params.get('mode');
  const qCh = params.get('ch');
  const qT = parseFloat(params.get('t') || '0');
  const qDrawer = params.get('drawer') === '1';

  if (qMode === 'quiz' || window.location.hash === '#quiz') {
    // 线上访问旧 ?mode=quiz 链接时自动跳转至严格隔离的 独立答题页 quiz.html
    if (/^https?:/i.test(window.location.protocol) && !params.get('stay')) {
      const room = params.get('room');
      const target = new URL('./quiz.html', window.location.href);
      if (room) target.searchParams.set('room', room);
      window.location.replace(target.href);
      return;
    }
    enterQuizView();
  } else if (qMode === 'vr') {
    const sIdx = Math.max(0, Math.min(3, Number(params.get('scene') || '0') || 0));
    enterVrView(sIdx, true);
  } else if (qMode === 'sandbox') {
    enterSandboxView(true);
  } else if (qMode === 'opening') {
    document.body.classList.add('instant-jump');
    enterCinemaView(0, false, 0, true, true);
    setTimeout(() => document.body.classList.remove('instant-jump'), 600);
  } else if (qCh !== null) {
    document.body.classList.add('instant-jump');
    const idx = Math.max(0, Math.min(STORYBOARD.length - 1, Number(qCh) - 1));
    enterCinemaView(idx, false, isNaN(qT) ? 0 : qT, true, false);
    playing = false;
    pauseBadge.classList.remove('visible');
    if (qDrawer) setArchiveOpen(true);
    setTimeout(() => document.body.classList.remove('instant-jump'), 600);
  } else {
    enterExhibitionView();
  }
});
