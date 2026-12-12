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

const femaleAudio = import.meta.glob('../assets/audio/female/*.mp3', {eager:true,query:'?url',import:'default'});

/**
 * 2.39:1 宽银幕 3D 战史交互纪录片分镜脚本
 * - 完整保留 6 段旁白音频与精准单行字幕时间轴 (exactSubtitles.json)
 * - 全面升级为「历史油画 × 3D 实体战史沙盘」合理节拍轮换（每段画面切换严密踩合旁白语义）
 * - 润色各章副标题与导语文案，摒弃单一时间开头的模板腔
 */
const chapters = [
  {
    id: 'ch01',
    cnNum: '壹',
    dateCn: '1934.10 · 赣南于都',
    title: '于都夜渡',
    navLabel: '于都夜渡',
    caption: '于都河边，乡亲们把自家的门板抬来搭桥。',
    stationIdx: 0,
    audio: ch01Audio,
    voiceDuration: exactSubtitles.ch01.duration,
    duration: Number((exactSubtitles.ch01.duration + 1.6).toFixed(2)),
    subtitles: exactSubtitles.ch01.cues,
    mood: 'somber',
    titleShow: [0.05, 4.65],
    segments: [
      {t0:0,mode:'painting',imgA:night,weather:'fire'},
      {at:2,mode:'painting',imgA:img01,weather:'fire'},
      {at:4,mode:'terrain',preset:'yudu',flight:[0,.092,-.5, .25,48,29]},
      {at:6,mode:'painting',imgA:night,weather:'fire'},
    ],
    theater: 'yudu',
  },
  {
    id: 'ch02',
    cnNum: '贰',
    dateCn: '1934.11–12 · 湘桂边界',
    title: '血战湘江',
    navLabel: '血战湘江',
    caption: '从出发到渡过湘江，中央红军由八万六千余人减至三万余人。',
    stationIdx: 1,
    audio: ch02Audio,
    voiceDuration: exactSubtitles.ch02.duration,
    duration: Number((exactSubtitles.ch02.duration + 1.8).toFixed(2)),
    subtitles: exactSubtitles.ch02.cues,
    mood: 'somber',
    titleShow: [0.05, 3.95],
    segments: [
      {t0:0,mode:'painting',imgA:img02,weather:'fire'},
      {at:1,mode:'terrain',preset:'xiangjiang',flight:[.092,.125,.51,-.22,36,27]},
      {at:4,mode:'painting',imgA:img02,weather:'fire'},
    ],
    theater: 'xiangjiang',
  },
  {
    id: 'ch03',
    cnNum: '叁',
    dateCn: '1935.01–05 · 黔北川滇',
    title: '遵义转折 · 四渡赤水',
    navLabel: '四渡赤水',
    caption: '从遵义到金沙江，地图上留下了一条曲折的红线。',
    stationIdx: 3,
    audio: ch03Audio,
    voiceDuration: exactSubtitles.ch03.duration,
    duration: Number((exactSubtitles.ch03.duration + 1.6).toFixed(2)),
    subtitles: exactSubtitles.ch03.cues,
    mood: 'somber',
    titleShow: [0.05, 5.32],
    segments: [
      {t0:0,mode:'painting',imgA:img03},
      {at:3,mode:'terrain',preset:'chishui',flight:[.25,.375,.25,-.35,32,35]},
      {at:5,mode:'painting',imgA:img04},
      {at:6,mode:'painting',imgA:img05},
    ],
    theater: 'chishui',
  },
  {
    id: 'ch04',
    cnNum: '肆',
    dateCn: '1935.05.29 · 大渡河峡谷',
    title: '飞夺泸定桥',
    navLabel: '飞夺泸定桥',
    caption: '有人攀着铁索前进，有人跟在身后铺上桥板。',
    stationIdx: 5,
    audio: ch04Audio,
    voiceDuration: exactSubtitles.ch04.duration,
    duration: Number((exactSubtitles.ch04.duration + 1.6).toFixed(2)),
    subtitles: exactSubtitles.ch04.cues,
    mood: 'somber',
    titleShow: [0.05, 4.6],
    segments: [
      {t0:0,mode:'painting',imgA:img06,weather:'rain'},
      {at:1,mode:'terrain',preset:'luding',flight:[.54,.625,1.16,.32,40,22]},
      {at:3,mode:'painting',imgA:img06,weather:'fire'},
    ],
    theater: 'luding',
  },
  {
    id: 'ch05',
    cnNum: '伍',
    dateCn: '1935.06–08 · 川西横断山脉',
    title: '雪山草地',
    navLabel: '雪山草地',
    caption: '山下已是夏天，夹金山上却仍有冰雪。',
    stationIdx: 6,
    audio: ch05Audio,
    voiceDuration: exactSubtitles.ch05.duration,
    duration: Number((exactSubtitles.ch05.duration + 1.6).toFixed(2)),
    subtitles: exactSubtitles.ch05.cues,
    mood: 'somber',
    titleShow: [0.05, 2.85],
    segments: [
      {t0:0,mode:'painting',imgA:img07,weather:'snow'},
      {at:3,mode:'terrain',preset:'jiajin',flight:[.75,.875,-.3,.49,36,21]},
      {at:4,mode:'painting',imgA:img08,weather:'rain'},
    ],
    theater: 'jiajin',
  },
  {
    id: 'ch06',
    cnNum: '陆',
    dateCn: '1935.10–1936.10 · 西北',
    title: '胜利会师',
    navLabel: '胜利会师',
    caption: '中央红军到达陕北。一年后，三大主力先后会师。',
    stationIdx: 8,
    audio: ch06Audio,
    voiceDuration: exactSubtitles.ch06.duration,
    duration: Number((exactSubtitles.ch06.duration + 2.4).toFixed(2)),
    subtitles: exactSubtitles.ch06.cues,
    mood: 'triumph',
    titleShow: [0.05, 5.5],
    segments: [
      {t0:0,mode:'terrain',preset:'huining',flight:[.875,1,.13,-.13,72,46]},
      {at:2,mode:'painting',imgA:img09},
      {at:3,mode:'painting',imgA:summit,weather:'gold'},
    ],
    theater: 'huining',
  },
];

// Cut on the spoken phrase, including when the narrator changes.
export function storyboardFor(female = false) {
  return chapters.map(ch => {
    const timing = exactSubtitles[ch.id];
    const subtitles = female ? timing.femaleCues : timing.cues;
    const audio = female ? femaleAudio[`../assets/audio/female/${ch.id}.mp3`] : ch.audio;
    const segments = ch.segments.map(shot=>({...shot,t0:shot.at ? subtitles[shot.at].t0 : 0}));
    return {...ch, audio, subtitles, segments};
  });
}
export const STORYBOARD = storyboardFor();
