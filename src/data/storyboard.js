import exactSubtitles from './exactSubtitles.json';

import ch01Audio from '../assets/audio/ch01.mp3';
import ch02Audio from '../assets/audio/ch02.mp3';
import ch03Audio from '../assets/audio/ch03.mp3';
import ch04Audio from '../assets/audio/ch04.mp3';
import ch05Audio from '../assets/audio/ch05.mp3';
import ch06Audio from '../assets/audio/ch06.mp3';

import img01 from '../assets/01_ruijin.jpg';
import img02 from '../assets/02_xiangjiang.jpg';
import img03 from '../assets/03_zunyi.jpg';
import img05 from '../assets/05_jinsha.jpg';
import img06 from '../assets/06_luding.jpg';
import img07 from '../assets/07_jiajin.jpg';
import img08 from '../assets/08_songpan.jpg';
import img09 from '../assets/09_huining.jpg';

/**
 * 2.39:1 宽银幕 3D 战史交互纪录片分镜脚本
 * - 完整保留 6 段旁白音频与精准单行字幕时间轴 (exactSubtitles.json)
 * - 全面升级为「历史油画 × 3D 实体战史沙盘」合理节拍轮换（每段画面切换严密踩合旁白语义）
 * - 润色各章副标题与导语文案，摒弃单一时间开头的模板腔
 */
export const STORYBOARD = [
  {
    id: 'ch01',
    cnNum: '壹',
    dateCn: '1934.10 · 赣南于都',
    title: '于都夜渡',
    navLabel: '于都夜渡',
    caption: '火把映亮秋夜河面，八万六千名年轻战士告别红都，踏向未知山河',
    stationIdx: 0,
    audio: ch01Audio,
    voiceDuration: exactSubtitles.ch01.duration,
    duration: Number((exactSubtitles.ch01.duration + 1.6).toFixed(2)),
    subtitles: exactSubtitles.ch01.cues,
    mood: 'somber',
    titleShow: [0.3, 23.7],
    // 0–7.8s 夜渡于都河历史油画 -> 7.8s起 切入 3D 赣南沙盘展示 8.6万出征与 50万+ 封锁态势
    segments: [
      { t0: 0, mode: 'painting', imgA: img01, objPos: '38% center' },
      { t0: 7.8, mode: 'terrain', preset: 'yudu', stationIdx: 0 },
    ],
    theater: 'yudu',
  },
  {
    id: 'ch02',
    cnNum: '贰',
    dateCn: '1934.11–12 · 湘桂边界',
    title: '血战湘江',
    navLabel: '血战湘江',
    caption: '五昼夜血火阻击，用超过半数将士的生命强行撕开西进生路',
    stationIdx: 1,
    audio: ch02Audio,
    voiceDuration: exactSubtitles.ch02.duration,
    duration: Number((exactSubtitles.ch02.duration + 1.8).toFixed(2)),
    subtitles: exactSubtitles.ch02.cues,
    mood: 'somber',
    titleShow: [0.3, 27.6],
    // 0–16.0s 3D 湘江三面立体合围兵棋 -> 16.0s起 随“锐减至三万余人”切入血战湘江悲壮油画
    segments: [
      { t0: 0, mode: 'terrain', preset: 'xiangjiang', stationIdx: 1 },
      { t0: 16.0, mode: 'painting', imgA: img02, objPos: '36% center' },
    ],
    theater: 'xiangjiang',
    attritionStart: 13.6,
    attritionEnd: 20.6,
  },
  {
    id: 'ch03',
    cnNum: '叁',
    dateCn: '1935.01–05 · 黔北川滇',
    title: '遵义转折 · 四渡赤水',
    navLabel: '四渡赤水',
    caption: '危急关头的思想觉醒，以三万铁脚板在赤水河谷牵动四十万重兵',
    stationIdx: 3,
    audio: ch03Audio,
    voiceDuration: exactSubtitles.ch03.duration,
    duration: Number((exactSubtitles.ch03.duration + 1.6).toFixed(2)),
    subtitles: exactSubtitles.ch03.cues,
    mood: 'somber',
    titleShow: [0.3, 24.2],
    // 0–5.8s 遵义会议油画 -> 5.8–16.8s 3D 四渡赤水迂回沙盘 -> 16.8s起 巧渡金沙江七条木船油画
    segments: [
      { t0: 0, mode: 'painting', imgA: img03, objPos: '38% center' },
      { t0: 5.8, mode: 'terrain', preset: 'chishui', stationIdx: 3 },
      { t0: 16.8, mode: 'painting', imgA: img05, objPos: '36% center' },
    ],
    theater: 'chishui',
  },
  {
    id: 'ch04',
    cnNum: '肆',
    dateCn: '1935.05.29 · 大渡河峡谷',
    title: '飞夺泸定桥',
    navLabel: '飞夺泸定桥',
    caption: '冒雨昼夜狂奔二百四十里，二十二勇士攀附光秃铁索撕裂东岸火墙',
    stationIdx: 5,
    audio: ch04Audio,
    voiceDuration: exactSubtitles.ch04.duration,
    duration: Number((exactSubtitles.ch04.duration + 1.6).toFixed(2)),
    subtitles: exactSubtitles.ch04.cues,
    mood: 'somber',
    titleShow: [0.3, 24.2],
    // 0–5.0s 3D 大渡河峡谷急行路线 -> 5.0s起 切入飞夺泸定桥油画 + 右侧工程剖面蓝图
    segments: [
      { t0: 0, mode: 'terrain', preset: 'luding', stationIdx: 5 },
      { t0: 5.0, mode: 'painting', imgA: img06, objPos: '36% center' },
    ],
    assaultStart: 15.0,
    assaultEnd: 20.8,
    theater: 'luding',
  },
  {
    id: 'ch05',
    cnNum: '伍',
    dateCn: '1935.06–08 · 川西横断山脉',
    title: '雪山草地',
    navLabel: '雪山草地',
    caption: '南方单衣迎战四千一百一十四米风雪垭口，走过人类生理与意志的边界',
    stationIdx: 6,
    audio: ch05Audio,
    voiceDuration: exactSubtitles.ch05.duration,
    duration: Number((exactSubtitles.ch05.duration + 1.6).toFixed(2)),
    subtitles: exactSubtitles.ch05.cues,
    mood: 'somber',
    titleShow: [0.3, 26.0],
    // 0–3.2s 3D 川西雪峰 -> 3.2s起 夹金山->松潘草地高清油画叠化（主体构图左偏，避让右侧玻璃卡片）
    segments: [
      { t0: 0, mode: 'terrain', preset: 'jiajin', stationIdx: 6 },
      {
        t0: 3.2,
        mode: 'painting',
        imgA: img07,
        imgB: img08,
        objPos: '24% center',
        crossfadeStart: 0.42,
        crossfadeEnd: 0.56,
      },
    ],
    theater: 'jiajin',
  },
  {
    id: 'ch06',
    cnNum: '陆',
    dateCn: '1936.10 · 甘肃会宁 / 将台堡',
    title: '会宁会师',
    navLabel: '会宁会师',
    caption: '三大主力历经七百四十四昼夜淬火重逢，革命火种自此扎根西北高原',
    stationIdx: 8,
    audio: ch06Audio,
    voiceDuration: exactSubtitles.ch06.duration,
    duration: Number((exactSubtitles.ch06.duration + 2.4).toFixed(2)),
    subtitles: exactSubtitles.ch06.cues,
    mood: 'triumph',
    titleShow: [0.3, 26.0],
    // 0–11.6s 3D 三大主力三路汇合沙盘 -> 11.6s起 切入会宁金色会师油画 + 结语及扫码答题入口
    segments: [
      { t0: 0, mode: 'terrain', preset: 'huining', stationIdx: 8 },
      { t0: 11.6, mode: 'painting', imgA: img09, objPos: '38% center' },
    ],
    theater: 'huining',
  },
];
