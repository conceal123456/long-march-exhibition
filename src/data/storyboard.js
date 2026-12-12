import exactSubtitles from './exactSubtitles.json';

import ch01Audio from '../assets/audio/ch01.mp3';
import ch02Audio from '../assets/audio/ch02.mp3';
import ch03Audio from '../assets/audio/ch03.mp3';
import ch04Audio from '../assets/audio/ch04.mp3';
import ch05Audio from '../assets/audio/ch05.mp3';
import ch06Audio from '../assets/audio/ch06.mp3';

import night from '../assets/ink/night.webp';
import summit from '../assets/ink/summit.webp';
import img04 from '../assets/04_chishui.jpg';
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
    titleShow: [0.05, 4.65],
    segments: [
      {t0:0,mode:'painting',imgA:night,weather:'fire'},
      {t0:5.2,mode:'painting',imgA:img01,weather:'fire'},
      {t0:11.5,mode:'terrain',preset:'yudu',flight:[0,.092,-.5, .25,48,29]},
      {t0:18.7,mode:'painting',imgA:night,weather:'fire'},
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
    titleShow: [0.05, 3.95],
    segments: [
      {t0:0,mode:'painting',imgA:img02,weather:'fire'},
      {t0:4.35,mode:'terrain',preset:'xiangjiang',flight:[.092,.125,.51,-.22,36,27]},
      {t0:13.9,mode:'painting',imgA:img02,weather:'fire'},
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
    titleShow: [0.05, 5.32],
    segments: [
      {t0:0,mode:'painting',imgA:img03},
      {t0:5.82,mode:'terrain',preset:'chishui',flight:[.25,.375,.25,-.35,32,35]},
      {t0:13.65,mode:'painting',imgA:img04},
      {t0:16.5,mode:'painting',imgA:img05},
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
    titleShow: [0.05, 4.6],
    segments: [
      {t0:0,mode:'painting',imgA:img06,weather:'rain'},
      {t0:5.12,mode:'terrain',preset:'luding',flight:[.54,.625,1.16,.32,40,22]},
      {t0:10.28,mode:'painting',imgA:img06,weather:'fire'},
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
    titleShow: [0.05, 2.85],
    segments: [
      {t0:0,mode:'painting',imgA:img07,weather:'snow'},
      {t0:6.71,mode:'terrain',preset:'jiajin',flight:[.75,.875,-.3,.49,36,21]},
      {t0:11.74,mode:'painting',imgA:img08,weather:'rain'},
      {t0:18.36,mode:'painting',imgA:img07,weather:'snow'},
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
    titleShow: [0.05, 5.5],
    segments: [
      {t0:0,mode:'painting',imgA:img09},
      {t0:6.73,mode:'terrain',preset:'huining',flight:[.875,1,.13,-.13,72,46]},
      {t0:13.5,mode:'painting',imgA:summit,weather:'gold'},
    ],
    theater: 'huining',
  },
];
