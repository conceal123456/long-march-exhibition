import imgBeltRen from '../assets/artifacts/food_belt_ren.jpg';
import imgBeltMcpc from '../assets/artifacts/food_belt_mcpc.jpg';
import imgGrasslandFood from '../assets/artifacts/sichuan_extra_4.jpg';
import imgSnowCloth from '../assets/artifacts/sichuan_extra_2.jpg';
import imgSandalsCase from '../assets/artifacts/cloth_sandals_lm.jpg';
import imgSandalSingle from '../assets/artifacts/cloth_sandal_single.jpg';
import imgHanyang88 from '../assets/artifacts/weapon_hanyang88.jpg';
import imgLudingWeapons from '../assets/artifacts/weapon_luding_weapons.jpg';
import imgLudingChain from '../assets/artifacts/weapon_luding_chain.jpg';

/**
 * 静态实物数字展厅数据（全采用国家/省级博物馆馆藏真实文物实拍图，Wikimedia Commons 开源授权）
 * 围绕「食 · 行军给养」「衣 · 单衣草鞋」「械 · 简陋武装」三大微观实证切口展开
 */
export const EXHIBITION_SECTIONS = [
  {
    id: 'sec-food',
    code: '第一展区 · 食',
    title: '行军给养 · 断粮绝境中的生命底线',
    lead: '穿越海拔 3,500 米以上的高寒草地时，红军人均仅携数斤青稞炒面。断粮之后，野菜、草根与牛皮带成为维系生命的最后口粮。',
    contrastRed: '红军：青稞炒面、辨识百余种野菜、冷水泡烤牛皮带充饥',
    contrastBlue: '国民党追兵：依托公路网与后方粮站维持常规野战补给',
    items: [
      {
        id: 'food-01',
        tag: '展品 01 · 食',
        name: '任弼时长征时期使用过的皮带',
        meta: '过草地切段煮食遗痕 · 博物馆实物实拍',
        image: imgBeltRen,
        source: '实拍馆藏文物（Wikimedia Commons · CC BY-SA 4.0）',
        stat: '每段约两寸 · 火烤水煮分食',
        brief: '皮带边缘留有清晰的刀切缺口。红二方面军过草地断粮时，任弼时与警卫员将皮带切成小段，先用火烧去绒毛，再放进铁锅熬煮分食，戏称“吃煮牛肉”。',
        detail: '高寒松潘草地人烟绝迹、水草含毒，部队携带的青稞炒面很快耗尽。战士们在泥沼间寻觅灰灰菜、牛耳大黄等野菜，直至野菜也无处可寻时，便把随身牛皮带、马鞍皮割成细条浸泡熬汤，靠极少热量支撑着走出死亡沼泽。',
      },
      {
        id: 'food-02',
        tag: '展品 02 · 食',
        name: '过草地吃剩的皮带与随军皮囊',
        meta: '中国共产党历史展览馆实拍 · 革命信念见证',
        image: imgBeltMcpc,
        source: '中国共产党历史展览馆实拍（Wikimedia Commons · CC BY-SA 4.0）',
        stat: '忍饥留存半截 · 刻字带抵延安',
        brief: '红军战士周广才过草地时与战友分食了大半条牛皮带，强忍饥饿留下最后半截，在背面烫刻“长征记”三字，立誓带它到延安见党中央。',
        detail: '展柜中并列陈列的残存皮带与行军皮囊，真实记录了长征途中最极端的生存考验。一条原本用于束紧军衣的牛皮带，在绝境里既是维系生命的粮食，也是“宁肯挨饿也不抛下信仰”的精神坐标。',
      },
      {
        id: 'food-03',
        tag: '展品 03 · 食',
        name: '过草地煮野菜铁盆、马灯与野菜标本',
        meta: '四川博物院馆藏展柜实拍 · 荒原求生档案',
        image: imgGrasslandFood,
        source: '四川博物院馆藏实拍（Wikimedia Commons · CC0）',
        stat: '海拔 3,550m · 昼夜雨雪冰雹交替',
        brief: '斑驳变形的铁盆曾在荒原草墩旁架起微弱篝火熬煮野菜汤，展板中同步陈列着当年红军冒着中毒风险亲身试吃筛选出的高寒野菜标本。',
        detail: '草地气候一日四季，干柴极度匮乏，许多战士甚至来不及把水烧开，只能就着浑浊的死水吞咽生青稞面或苦涩的野草。朱德、周恩来等指挥员同样与普通战士共分一盆野菜汤，官兵一致成为走出绝境的关键凝聚力。',
      },
    ],
  },
  {
    id: 'sec-cloth',
    code: '第二展区 · 衣',
    title: '单衣草鞋 · 南方布衣迎战雪域寒风',
    lead: '中央红军出发自亚热带赣南苏区，多数战士只着单层灰粗布衣、脚踏自编草鞋。正是这身单薄装束，翻越了零下二十摄氏度的夹金山垭口。',
    contrastRed: '红军：单层灰粗布衣、自编麻布草鞋、铁制防滑脚马子',
    contrastBlue: '自然绝境：海拔 4,114 米夹金山、含氧量不足平原 60%、终年暴雪',
    items: [
      {
        id: 'cloth-01',
        tag: '展品 04 · 衣',
        name: '过雪山草地自编草鞋与破絮旧衣',
        meta: '四川博物院实拍 · 行军御寒实物',
        image: imgSnowCloth,
        source: '四川博物院馆藏实拍（Wikimedia Commons · CC0）',
        stat: '平均 3 天磨穿一双 · 单衣抵严寒',
        brief: '展柜中成对陈列着红军翻雪山过草地时亲手编织的草鞋，以及磨出棉絮的破旧寒衣与随身铁皮干粮盒。',
        detail: '长征行军多在砾石山道与冰冷泥沼中穿行，一双普通稻草鞋往往走两三天就会磨穿。行军间隙，战士们一边宿营一边用稻草、棕榈皮和破布条打草鞋，绑紧脚踝防止陷入沼泽，用双脚一步步丈量出二万五千里。',
      },
      {
        id: 'cloth-02',
        tag: '展品 05 · 衣',
        name: '过雪山防滑铁脚马子、皮草鞋与茶缸',
        meta: '中国人民革命军事博物馆实拍 · 雪山行军套组',
        image: imgSandalsCase,
        source: '军事博物馆展柜实拍（Wikimedia Commons · CC BY-SA 4.0）',
        stat: '铁齿咬合冰坡 · 辣椒汤驱寒',
        brief: '展柜同框呈现红军套在草鞋底防滑的铁质「脚马子」、兽皮草鞋、煮野菜搪瓷茶缸以及战士肖明志吃剩的半截皮带。',
        detail: '面对夹金山陡峭的冰壁与积雪山脊，没有现代冰爪与冲锋衣的红军向当地藏族群众请教，将简易铁齿「脚马子」绑在草鞋底下抓地防滑，出发前喝一碗热生姜辣椒汤，手拉手排成长龙寸步挪过雪线。',
      },
      {
        id: 'cloth-03',
        tag: '展品 06 · 衣',
        name: '红军手工编织布条麻绳草鞋特写',
        meta: '苏区军民鱼水情 · 贴身行军装具',
        image: imgSandalSingle,
        source: '博物馆馆藏文物实拍（Wikimedia Commons · CC BY-SA 4.0）',
        stat: '布条缠绕防磨血泡 · 寸步血汗',
        brief: '细密交织的草绳中嵌着红褐色粗布条，用于加固鞋底并减轻对脚背的磨损。许多战士的草鞋里都缠着出发前亲人塞入的布条与麻线。',
        detail: '1934年10月夜渡于都河前，赣南老区群众日夜赶编数万双草鞋送到部队。这双看似朴素的草鞋，既承载着苏区百姓的嘱托，也在两年的昼夜急行军中见证了平均年龄不到二十岁的红军铁脚板。',
      },
    ],
  },
  {
    id: 'sec-weapon',
    code: '第三展区 · 械',
    title: '简陋武装 · 万国杂牌对抗立体围堵',
    lead: '出征瑞金时，八万六千红军仅配备约三万三千支长短枪，型号繁杂、口径不一，人均弹药不足百发，却要直面配备德械师、重炮与空军的数十万重兵。',
    contrastRed: '红军：汉阳造/杂牌步枪、驳壳枪、大刀、土制木柄手榴弹，全靠缴获补充',
    contrastBlue: '国民党重兵：德械师主力、轻重机枪火力网、野战重炮与空军轮番轰炸',
    items: [
      {
        id: 'weapon-01',
        tag: '展品 07 · 械',
        name: '「汉阳造」步枪真品',
        meta: '汉阳兵工厂制 · 红军主力步枪型号之一',
        image: imgHanyang88,
        source: '博物馆馆藏实拍（Wikimedia Commons · CC BY-SA 4.0）',
        stat: '有效射程约 400m · 人均不足百弹',
        brief: '清末民初仿制的老式栓动步枪，连同中正式、三八式与各类地方杂牌枪支构成红军主要火力，弹药全靠战场上从敌军手中缴获补给。',
        detail: '长征途中缺乏稳固后方兵工厂，枪支损坏只能靠随军修械所敲打拼装，子弹打光便上刺刀或挥大刀近身肉搏。正是在如此悬殊的火力代差下，红军依靠高度灵活的运动战与夜战打破了数十万大军的围追堵截。',
      },
      {
        id: 'weapon-02',
        tag: '展品 08 · 械',
        name: '飞夺泸定桥所用大刀与驳壳枪',
        meta: '四川博物院实拍 · 二十二勇士近战突击利器',
        image: imgLudingWeapons,
        source: '四川博物院馆藏实拍（Wikimedia Commons · CC0）',
        stat: '22 名勇士 · 挂马刀持驳壳强攻',
        brief: '宽刃厚背的环首大刀与毛瑟 C96 驳壳枪（俗称“盒子炮”），正是 1935 年 5 月 29 日红四团二十二名突击队员攀爬泸定桥铁索时的典型单兵配装。',
        detail: '在狭窄摇晃的十三根光秃铁索上无法展开长枪队形，突击队员背挂大刀、腰插手榴弹、手持短小连发的驳壳枪，在桥西轻重机枪掩护下边爬链边向东桥堡火墙投弹突击，两小时内奇迹般夺下天险。',
      },
      {
        id: 'weapon-03',
        tag: '展品 09 · 械',
        name: '红军强夺泸定桥原桥铁索链段',
        meta: '馆藏历史铁证 · 十三根悬空铁索真品',
        image: imgLudingChain,
        source: '博物馆馆藏实拍（Wikimedia Commons · CC0）',
        stat: '单环粗重锻铁 · 悬于大渡河十余丈',
        brief: '厚重沧桑的锻铁环链曾横跨 103.67 米的大渡河急流之上。木板被敌抽空后，战士们正是徒手紧抓这样冰冷晃动的铁环冲破火网。',
        detail: '大渡河水势湍急、两岸绝壁如削，无法架设浮桥。红四团冒雨一昼夜强行军二百四十里抢抵桥头，踩着这十三根冰冷的铁索为中央红军北上打开了唯一的生命通道。',
      },
    ],
  },
];
