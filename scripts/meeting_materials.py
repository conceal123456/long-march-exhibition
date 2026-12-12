"""从展馆题库生成同版讲稿与练习册。依赖 python-docx。"""
from pathlib import Path
import json
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement as el
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT

root = Path(__file__).resolve().parents[1]
out = root/'会议材料'
out.mkdir(exist_ok=True)
bank = json.JSONDecoder().raw_decode((root/'src/data/quizBank.js').read_text('utf8').split('QUIZ_BANK = ')[1])[0]
assert len(bank) == 20 and len({q['id'] for q in bank}) == 20
sources = [
 ('于都河上的浮桥', '共产党员网', 'https://www.12371.cn/2021/11/05/ARTI1636107451556178.shtml'),
 ('遵义会议和红军长征的胜利', '共产党员网', 'https://fuwu.12371.cn/2016/07/22/ARTI1469154834425831.shtml'),
 ('“图步”长征路，纪念长征胜利85周年', '共产党员网', 'https://www.12371.cn/2021/10/21/ARTI1634810104798403.shtml'),
 ('历史记忆中的长征（七）飞夺泸定桥', '共产党员网', 'https://xuexi.12371.cn/2016/12/16/ARTI1481870706956501.shtml'),
 ('历史记忆中的长征（八）红军翻越大雪山', '共产党员网', 'https://xuexi.12371.cn/2016/12/16/ARTI1481871917232610.shtml'),
 ('铁血长征数字展馆 · 衣装展区第 06 号展品', '本地展馆', None),
 ('长征中的六次会师', '中国纪检监察报', 'https://zgjjjc.ccdi.gov.cn/bqml/bqxx/201610/t20161025_88539.html'),
 ('红军长征中的会师', '国防部网', 'https://www.mod.gov.cn/gfbw/gfjy_index/js_214151/16418521.html'),
]
def book(title):
 d = Document()
 d.core_properties.title=title
 sec=d.sections[0]
 sec.page_width,sec.page_height=Inches(8.5),Inches(11)
 sec.left_margin=sec.right_margin=sec.top_margin=sec.bottom_margin=Inches(1)
 for name,size,face,bold,lead,before,after in [
  ('Normal',12,'宋体',False,21,0,5),('Heading 1',18,'黑体',True,29,0,10),
  ('Heading 2',14,'黑体',True,22,9,4),('提示',11,'楷体',False,17,1,6),
  ('题干',12,'宋体',True,19,9,2),('选项',11.5,'宋体',False,18,0,0),
  ('释义',11.5,'宋体',False,18,0,8)]:
  st=d.styles[name] if name in d.styles else d.styles.add_style(name,WD_STYLE_TYPE.PARAGRAPH)
  st.font.name='Times New Roman'
  st.font.size=Pt(size)
  st.font.bold=bold
  st.font.color.rgb=RGBColor(0,0,0)
  fonts=st.element.get_or_add_rPr().rFonts
  for a in list(fonts.attrib):
   if 'theme' in a.lower(): del fonts.attrib[a]
  fonts.set(qn('w:eastAsia'),face)
  pf=st.paragraph_format
  pf.line_spacing=Pt(lead)
  pf.space_before,pf.space_after=Pt(before),Pt(after)
  pf.keep_together=True
  pf.keep_with_next=name in ('题干','Heading 1','Heading 2','提示')
 f=sec.footer.paragraphs[0]
 f.alignment=WD_ALIGN_PARAGRAPH.CENTER
 f.add_run(title+'　·　').font.size=Pt(10)
 field=el('w:fldSimple')
 field.set(qn('w:instr'),'PAGE')
 f._p.append(field)
 return d

d=book('铁血长征 · 现场讲稿')
def line(txt,style='Normal'):
 p=d.add_paragraph(txt,style)
 if style=='Normal':p.paragraph_format.first_line_indent=Pt(24)
 return p
def head(t,new=False):
 p=line(t,'Heading 1')
 p.paragraph_format.page_break_before=new
def sub(t):line(t,'Heading 2')
def cue(t):line('［操作］'+t,'提示')
head('从一双草鞋出发')
line('入党积极分子专题展示　｜　约 6 分钟，含短片，答题时间另计。方括号内提示不朗读。','提示')
sub('一、诗里的一个“寒”字')
cue('停在“诗引”。开口前点“重展诗卷”，让全场看几秒。')
line('各位老师、同学，大家好。请大家看屏幕上这首《七律·长征》。读到“大渡桥横铁索寒”，我想请大家把目光在这个“寒”字上多停一会儿。')
line('我们读这句诗，只需要几秒钟。可真正站在桥头的人，脚下是急流，眼前的桥板又被拆去了大半。今天，我想和大家一起，看看他们脚下的路。')
sub('二、从桥面走到草地')
cue('点“四境全景”，进入“飞夺泸定桥”。点桥面上的 02，稍停，再点“收起”。')
line('请看这几根铁索。前面有人攀着铁索向前，后面还有战友跟上来，一块一块把木板铺回去。以前我只记住了冲在最前面的二十二名勇士。这一次，我也想到了那些扛着木板的人。')
cue('在底部选“过松潘草地”，点“转身”。镜头停稳后，点溪边的 04，再点“对照馆藏”。')
line('现在，请大家找一找溪边的那双草鞋。刚才的山河是艺术复原，现在打开的是馆藏照片。大家可以看看鞋底，绳子一股压着一股，鞋面还缠着布条。')
line('要是穿着它在雨里走上一天，鞋里灌进了泥水，脚上又磨出了泡，第二天早晨，还得把这双湿鞋穿回去。想到这儿，我才觉得，诗里那个“寒”字，离我们很近。')
sub('三、把路放回地图上')
cue('点“返回全景”，再点顶部“3D 沙盘”和“沿线飞行”。到“四渡赤水”附近可暂停。')
line('从鞋底抬起头，再来看地图。大家留意贵州北部这段来回转折的路线。遵义会议之后，中央红军四渡赤水。我们现在能一眼看到终点，当时走在路上的人，却要一边走，一边判断下一步。')

head('从一块门板，讲到今天',True)
sub('四、六幕短片')
cue('在沙盘顶部点“纪录片”，自动从第一幕开播。默认男声，底栏可切换为女声。')
line('接下来这段短片，大约两分半钟。请大家留意第一幕里的一个细节。天已经黑了，于都河边的乡亲们，为什么要把自家的门板卸下来？')
cue('完整播放，期间不用解说。听到“就在脚下”后，等画面淡出再接话。网页会自动进入测验。')
line('片头的门板，用来搭浮桥。我们常说群众支持红军，落到于都河边的一个家庭，就是卸下自家的门，给远行的人铺路。')
sub('五、请同学们试一试')
cue('联网互动时点击二维码放大。答题后按 Esc 收起。若离线，点“现场答题”，由大家举手选答案。')
line('刚才影片里出现了两个十月。先请大家想一想，中央红军到达陕北，和三大主力胜利会师，相隔了多久？')
cue('等同学回答，再公布答案。若安排手机互动，可接着读下一段。')
line('相隔约一年。1935年10月，中央红军到达陕北吴起镇。1936年10月，三大主力在会宁、将台堡先后会师。')
line('请大家扫码，填一个昵称。每人随机抽五题。交卷后，我们挑一道分歧最大的题，回展馆找答案。')
sub('六、我们这一代的长征路')
cue('收起二维码，面向老师和同学。')
line('“每一代人有每一代人的长征路。”作为一名入党积极分子，我想从身边的小事做起。')
line('做小组作业时，哪怕自己的部分做完了，如果同伴还在为一份资料发愁，我愿意多留一会儿，和他一起把出处查清楚。')
line('从于都河边的门板，到雪地里伸出的手，我记住了，向前走的时候，也要回头看看同伴。我们这一代的长征路，就在脚下。谢谢大家。')
d.save(out/'铁血长征-现场讲稿.docx')

d=book('铁血长征 · 随堂题库')
for k,topic in enumerate(['启程、湘江与遵义','赤水、金沙江与泸定桥','雪山、草地与文物','陕北与胜利会师']):
 head(f'第{k+1}组　{topic}',k>0)
 line('单项选择，每题只有一个正确答案。　姓名 ____________　班级 ____________','提示')
 for j in range(k*5,k*5+5):
  q=bank[j]
  line(f'{j+1}．{q["question"]}（　　）','题干')
  for l,text in zip('ABCD',q['options']):
   opt=line(f'{l}.  {text}','选项')
   opt.paragraph_format.left_indent=Pt(20)
   opt.paragraph_format.keep_with_next=l!='D'
for k in range(2):
 head(f'答案与解析　{10*k+1}—{10*k+10} 题',True)
 line('每题末尾的字母索引对应末页资料。建议先让同学说出判断依据，再公布答案。','提示')
 for j in range(10*k,10*k+10):
  q=bank[j]
  a=q['answer']
  p=d.add_paragraph(style='释义')
  p.add_run(f'{j+1}．{"ABCD"[a]}　').bold=True
  p.add_run(q['explain']+'〔'+'、'.join(q['ref'])+'〕')
head('资料索引与使用说明',True)
line('以下资料供讲稿与题库共同使用。点击带下划线的标题可以打开原文。','提示')
for i,(name,pub,url) in enumerate(sources):
 p=d.add_paragraph(style='释义')
 p.add_run(chr(65+i)+'　').bold=True
 if url:
  link=el('w:hyperlink')
  link.set(qn('r:id'),p.part.relate_to(url,RT.HYPERLINK,is_external=True))
  run=p.add_run(name)
  run.underline=True
  link.append(run._r)
  p._p.append(link)
 else: p.add_run(name)
 p.add_run('　'+pub)
sub('把材料用在现场')
line('打印第 1 至 4 页可发给同学，每页五题。第 5 至 6 页供讲解时核对。手机和展馆每次从同一套题中随机抽取五题，顺序与纸面不同。')
line('扫码前，让手机和电脑连到同一个局域网，在电脑上运行“启动课堂极速扫码服务.bat”，使用自动打开的展馆。先用手机试扫一次，确认可以打开新版题目。')
line('直接打开离线展馆时，建议使用“现场答题”。如果演示机不能播放交互画面，可直接播放会议包里的男声版或女声版短片，再用纸质题库提问。')
d.save(out/'铁血长征-20题与解析.docx')
