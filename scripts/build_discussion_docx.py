"""
生成「入党积极分子长征精神专题讨论会」全流程方案与逐字主持讲稿 Word 文档 (.docx)。
"""

from pathlib import Path
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

ROOT = Path(__file__).resolve().parent.parent
OUT_DOCX = ROOT / "入党积极分子长征精神专题讨论会_全流程主持讲稿.docx"

CRIMSON = RGBColor(0x8B, 0x1E, 0x24)
GOLD_DARK = RGBColor(0x7A, 0x56, 0x1A)
INK = RGBColor(0x1F, 0x23, 0x29)
MUTED = RGBColor(0x5A, 0x60, 0x6A)


def set_run_font(run, font_name="微软雅黑", size_pt=11.5, bold=False, color=INK):
    run.font.name = font_name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), font_name)
    run._element.rPr.rFonts.set(qn("w:ascii"), font_name)
    run._element.rPr.rFonts.set(qn("w:hAnsi"), font_name)
    run.font.size = Pt(size_pt)
    run.bold = bold
    if color is not None:
        run.font.color.rgb = color


def set_paragraph_shading(paragraph, fill_hex):
    pPr = paragraph._p.get_or_add_pPr()
    pPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>'))


def set_paragraph_left_border(paragraph, color_hex="8B1E24", sz="20", space="8"):
    pPr = paragraph._p.get_or_add_pPr()
    pPr.append(
        parse_xml(
            f'<w:pBdr {nsdecls("w")}>'
            f'  <w:left w:val="single" w:sz="{sz}" w:space="{space}" w:color="{color_hex}"/>'
            f'</w:pBdr>'
        )
    )


def set_paragraph_bottom_border(paragraph, color_hex="C6A972", sz="8", space="4"):
    pPr = paragraph._p.get_or_add_pPr()
    pPr.append(
        parse_xml(
            f'<w:pBdr {nsdecls("w")}>'
            f'  <w:bottom w:val="single" w:sz="{sz}" w:space="{space}" w:color="{color_hex}"/>'
            f'</w:pBdr>'
        )
    )


def set_cell_shading(cell, fill_hex):
    cell._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>'))


def set_cell_margins(cell, top=80, bottom=80, left=120, right=120):
    cell._tc.get_or_add_tcPr().append(
        parse_xml(
            f'<w:tcMar {nsdecls("w")}>'
            f'  <w:top w:w="{top}" w:type="dxa"/>'
            f'  <w:bottom w:w="{bottom}" w:type="dxa"/>'
            f'  <w:left w:w="{left}" w:type="dxa"/>'
            f'  <w:right w:w="{right}" w:type="dxa"/>'
            f'</w:tcMar>'
        )
    )


def set_table_borders(table, color_hex="C6A972"):
    table._tbl.tblPr.append(
        parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            f'  <w:top w:val="single" w:sz="6" w:space="0" w:color="{color_hex}"/>'
            f'  <w:bottom w:val="single" w:sz="6" w:space="0" w:color="{color_hex}"/>'
            f'  <w:left w:val="none"/>'
            f'  <w:right w:val="none"/>'
            f'  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E5DDD0"/>'
            f'  <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E5DDD0"/>'
            f'</w:tblBorders>'
        )
    )


def add_page_number_field(run, field_name="PAGE"):
    f1 = OxmlElement("w:fldChar")
    f1.set(qn("w:fldCharType"), "begin")
    it = OxmlElement("w:instrText")
    it.set(qn("xml:space"), "preserve")
    it.text = f" {field_name} "
    f2 = OxmlElement("w:fldChar")
    f2.set(qn("w:fldCharType"), "separate")
    f3 = OxmlElement("w:fldChar")
    f3.set(qn("w:fldCharType"), "end")
    run._r.extend([f1, it, f2, f3])


def add_h2(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.keep_with_next = True
    set_paragraph_left_border(p, "8B1E24", "24", "8")
    set_paragraph_shading(p, "FAF5EE")
    r = p.add_run(text)
    set_run_font(r, "微软雅黑", 13, bold=True, color=CRIMSON)
    return p


def add_cue(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.left_indent = Cm(0.25)
    p.paragraph_format.right_indent = Cm(0.25)
    p.paragraph_format.line_spacing = 1.38
    set_paragraph_shading(p, "F5F2EB")
    set_paragraph_left_border(p, "B8860B", "16", "8")
    r1 = p.add_run("【大屏操作与控场提示】")
    set_run_font(r1, "微软雅黑", 9.8, bold=True, color=GOLD_DARK)
    r2 = p.add_run(text)
    set_run_font(r2, "微软雅黑", 9.8, bold=False, color=GOLD_DARK)
    return p


def add_para(doc, segs, indent=True):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(6.5)
    p.paragraph_format.line_spacing = 1.52
    if indent:
        p.paragraph_format.first_line_indent = Cm(0.85)
    for txt, is_bold, is_red in segs:
        r = p.add_run(txt)
        set_run_font(r, "微软雅黑", 11.2, bold=is_bold, color=(CRIMSON if is_red else INK))
    return p


def add_topic_box(doc, title, question, guide):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(5)
    p.paragraph_format.space_after = Pt(7)
    p.paragraph_format.left_indent = Cm(0.35)
    p.paragraph_format.right_indent = Cm(0.25)
    p.paragraph_format.line_spacing = 1.48
    p.paragraph_format.keep_together = True
    set_paragraph_shading(p, "FCF7F4")
    set_paragraph_left_border(p, "8B1E24", "18", "8")
    rt = p.add_run(f"{title}\n")
    set_run_font(rt, "微软雅黑", 11, bold=True, color=CRIMSON)
    rq = p.add_run(f"讨论问题：{question}\n")
    set_run_font(rq, "微软雅黑", 10.8, bold=True, color=INK)
    rg = p.add_run(f"引导思路：{guide}")
    set_run_font(rg, "微软雅黑", 10.2, bold=False, color=MUTED)
    return p


def build():
    doc = Document()
    for sec in doc.sections:
        sec.page_width = Cm(21.0)
        sec.page_height = Cm(29.7)
        sec.top_margin = Cm(2.2)
        sec.bottom_margin = Cm(2.1)
        sec.left_margin = Cm(2.4)
        sec.right_margin = Cm(2.4)

        hp = sec.header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        set_paragraph_bottom_border(hp, "D8C9AE", "4", "3")
        set_run_font(hp.add_run("入党积极分子「长征精神」专题讨论会 · 全流程主持讲稿"), "微软雅黑", 8.5, False, MUTED)

        fp = sec.footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(fp.add_run("第 "), "微软雅黑", 9, False, MUTED)
        r_p = fp.add_run()
        set_run_font(r_p, "微软雅黑", 9, False, MUTED)
        add_page_number_field(r_p, "PAGE")
        set_run_font(fp.add_run(" 页 / 共 "), "微软雅黑", 9, False, MUTED)
        r_n = fp.add_run()
        set_run_font(r_n, "微软雅黑", 9, False, MUTED)
        add_page_number_field(r_n, "NUMPAGES")
        set_run_font(fp.add_run(" 页"), "微软雅黑", 9, False, MUTED)

    # 标题
    pt = doc.add_paragraph()
    pt.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pt.paragraph_format.space_after = Pt(4)
    set_run_font(pt.add_run("入党积极分子「长征精神」专题讨论会"), "微软雅黑", 19.5, True, CRIMSON)

    ps = doc.add_paragraph()
    ps.alignment = WD_ALIGN_PARAGRAPH.CENTER
    ps.paragraph_format.space_after = Pt(12)
    set_paragraph_bottom_border(ps, "C6A972", "12", "6")
    set_run_font(ps.add_run("全流程组织方案与逐字主持讲稿（配合「铁血长征」数字展馆大屏使用）"), "微软雅黑", 10.5, False, MUTED)

    # 流程总览表
    tbl = doc.add_table(rows=7, cols=4)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl, "C6A972")
    hdrs = ("环节", "时长（标准版 / 精简版）", "大屏画面", "核心目标")
    col_w = (Cm(3.0), Cm(3.4), Cm(4.2), Cm(5.6))
    for i, h in enumerate(hdrs):
        c = tbl.rows[0].cells[i]
        c.width = col_w[i]
        set_cell_shading(c, "8B1E24")
        set_cell_margins(c, 80, 80, 90, 90)
        c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = c.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        set_run_font(p.add_run(h), "微软雅黑", 9.5, True, RGBColor(0xFA, 0xF6, 0xEE))

    flow_rows = [
        ("一、开场破冰", "1 分钟 / 30 秒", "静态实物展厅序厅", "交代讨论主题，从「同龄人视角」切入"),
        ("二、实物导览", "2 分钟 / 1 分钟", "食·衣·械馆藏文物展区", "用真实文物建立具象感受，抛出核心设问"),
        ("三、观影入景", "2.5 分钟 / 2.5 分钟", "2.39:1 3D 战史纪录片", "6 幕真实地形沙盘与油画轮换，完整感受征程"),
        ("四、专题研讨", "8–12 分钟 / 3 分钟", "停留在纪录片或历史档案", "围绕 3 个聚焦议题，组织积极分子轮流发言"),
        ("五、扫码竞答", "2–3 分钟 / 1.5 分钟", "幕三二维码 + 实时排行榜", "全员手机随机抽 5 题，大屏实时排榜+错题点评"),
        ("六、总结收尾", "1 分钟 / 40 秒", "排行榜或会宁会师结语", "提炼讨论共识，落脚新时代青年的长征路"),
    ]
    for ri, row_vals in enumerate(flow_rows, start=1):
        bg = "FCFBF8" if ri % 2 == 1 else "F7F3EC"
        for ci, val in enumerate(row_vals):
            c = tbl.rows[ri].cells[ci]
            c.width = col_w[ci]
            set_cell_shading(c, bg)
            set_cell_margins(c, 65, 65, 90, 90)
            p = c.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.32
            set_run_font(p.add_run(val), "微软雅黑", 9.2, bold=(ci == 0), color=(CRIMSON if ci == 0 else INK))

    # 环节一
    add_h2(doc, "环节一：开场破冰——从「同龄人」走进长征（约 1 分钟）")
    add_cue(doc, "提前在教室电脑双击打开「铁血长征_3D战史数字纪录片_单文件离线版.html」（或打开线上链接），按 F11 全屏，画面停在序厅首页。同时确认管理员后台已清空旧的彩排数据。")
    add_para(doc, [("各位同学、各位入党积极分子，大家好！", True, False)])
    add_para(doc, [
        ("今天我们小组围绕", False, False),
        ("「长征精神与新时代青年担当」", True, True),
        ("开展一次专题学习讨论。大家平时在课本和新闻里都听过不少长征故事，但为了让大家今天的讨论更有画面感、更接地气，我们先不直接念材料，而是借着大屏幕上这座", False, False),
        ("「铁血长征」数字展馆", True, False),
        ("，先看三组真实的馆藏文物、再看一段 2 分多钟的 3D 战史交互纪录片，看完之后我们结合几个现实问题展开交流，最后还会有一个全员手机扫码的 5 题小测验和实时榜单。", False, False),
    ])
    add_para(doc, [
        ("在开始之前，先请大家记住屏幕序厅里这四个数字里的最后一个——", False, False),
        ("长征途中，红军普通战士的平均年龄不到 20 岁。", True, True),
        ("也就是说，走过雪山草地的那群人，和今天坐在教室里的我们刚好同龄。下面我们带着这个视角，先走进第一部分实物展厅。", False, False),
    ])

    # 环节二
    add_h2(doc, "环节二：实物展厅导览——看清「食、衣、械」的真实处境（约 2 分钟）")
    add_cue(doc, "鼠标向下滚动进入「第一展区 · 食」，点击「展品 01 任弼时皮带」或「展品 02 半截皮带」打开放大灯箱，展示 10 秒后关闭，再依次往下扫过「第二展区 · 衣」与「第三展区 · 械」。")
    add_para(doc, [
        ("大家看大屏幕，这些不是效果图，而是中国共产党历史展览馆、军事博物馆和四川博物院的真实馆藏照片。", False, False),
    ])
    add_para(doc, [
        ("首先是", False, False),
        ("「食」", True, True),
        ("。放大看这条皮带，边缘有一排剪刀剪过的缺口。1935 年红军过海拔 3,500 米以上的松潘草地，炒面吃光、野菜挖尽，战士们只能把牛皮带剪成小段火烤水煮充饥。战士周广才吃掉大半条后，把最后半截留下来刻上「长征记」，立誓要带着它走到延安见党中央。", False, False),
    ])
    add_para(doc, [
        ("往下看", False, False),
        ("「衣」和「械」", True, True),
        ("。中央红军是从亚热带的江西瑞金出发的，大多数人只有单层灰布衣、脚上是走两三天就磨烂的草鞋；翻越零下二十度的夹金山时，没有羽绒服也没有登山靴，全靠把「脚马子」铁齿绑在草鞋底抓冰。武器差距更直观：1934 年出发时八万六千人，长短枪加起来只有约三万三千支，人均子弹不足百发，而对面是配备德械师、重炮和飞机的数十万正规军。", False, False),
    ])
    add_para(doc, [
        ("看清这三组实物，我们自然会产生一个疑问：", False, False),
        ("在吃穿武装全面落后的绝境下，是什么支撑着这群不到 20 岁的年轻人走完二万五千里的？", True, True),
        ("接下来我们一起看一段 2 分 25 秒的 3D 战史纪录片，看完后请大家结合片中的几个关键节点来谈谈各自的想法。", False, False),
    ])

    # 环节三
    add_h2(doc, "环节三：集体观影——2.39:1 3D 战史交互纪录片（约 2 分 30 秒）")
    add_cue(doc, "点击红色按钮「▶ 开启 3D 战史交互纪录片放映」，确认教室音响已打开。全片 6 幕自动连播约 2 分 25 秒，主持人保持安静让片内旁白与 3D 地形沙盘说话；若现场要强调某个节点，可按 Space 暂停（1–6 键切章，D 键可随时打开海拔与兵力双曲线档案抽屉）。")
    add_para(doc, [
        ("（影片播放结束前可按 Space 暂留第 6 幕会宁会师画面，或直接切入讨论环节；若影片自动跳到幕三，可先点左上角或保持在当前页展开讨论，待讨论结束后再邀请大家扫码。）", False, False),
    ], indent=False)

    # 环节四
    add_h2(doc, "环节四：分组 / 集体专题研讨——围绕 3 个核心议题交流（约 8–12 分钟）")
    add_cue(doc, "本环节是讨论会核心。建议从下面 3 个议题中选 2–3 个，每题请 2–3 位积极分子自由发言（每人 1–2 分钟），主持人听完后用一两句话承接点评即可。若总时长紧张（5–8 分钟精简版），可只选议题一和议题三各请 1–2 人发言。")

    add_para(doc, [
        ("刚才短短两分半钟，我们跟着真实地理沙盘走完了从于都夜渡、血战湘江，到遵义会议、四渡赤水、飞夺泸定桥、翻越雪山草地，再到三军会师的全程。其中几个数字很震撼：湘江五昼夜从 8.6 万锐减到 3 万余人；四渡赤水 3 万红军调动 40 万围堵重兵；红四团一昼夜急行 240 里、22 名勇士攀爬 103.67 米的 13 根光秃铁索。", False, False),
    ])
    add_para(doc, [
        ("下面进入我们的", False, False),
        ("主题讨论环节", True, True),
        ("，我准备了三个贴近我们自身的问题，大家可以挑最触动自己的一点来聊，不背书、不念稿，说真实感受就好：", False, False),
    ])

    add_topic_box(
        doc,
        "议题一：关于「信仰与选择」——为什么绝境中没有溃散？",
        "湘江战役损失过半、过草地连皮带都要煮着吃，换作今天不到 20 岁的年轻人，很难想象怎么坚持下来。你觉得当年支撑红军在绝境中不散架、甚至越战越勇的核心原因是什么？",
        "可引导同学从「革命理想高于天」（知道为什么而战）、「遵义会议后实事求是纠正错误路线」、「半条被子体现的军民鱼水情与严明纪律」等角度谈真实理解。",
    )
    add_topic_box(
        doc,
        "议题二：关于「转折与破局」——遵义会议和四渡赤水给我们的启示",
        "从血战湘江硬碰硬的惨烈代价，到遵义会议之后四渡赤水以弱胜强，同样是这支队伍，为什么局面彻底扭转了？这对我们在学习、科研或学生工作中遇到瓶颈时有什么启发？",
        "可引导同学联系「敢于直面问题、实事求是纠偏」「不教条照搬，学会根据实际情况灵活调整策略」来谈具体经历。",
    )
    add_topic_box(
        doc,
        "议题三：关于「新时代的长征路」——入党积极分子当下怎么做？",
        "我们今天不用吃草根树皮、也不用冒着炮火夺桥，那属于我们这代大学生的「雪山」和「草地」是什么？作为入党积极分子，在日常专业学习、科研攻关或服务同学中，具体能做好哪一件小事？",
        "鼓励大家落到具体行动，例如：啃下难懂的专业课与实验难关、遇到挫败不躺平、在班级和志愿服务中主动顶上去，避免空喊口号。",
    )

    add_para(doc, [
        ("（每位同学发言后，主持人简短衔接参考）", True, False),
        ("刚才 XX 同学提到的「从湘江到四渡赤水，靠的不只是拼命，还有实事求是找对方法」，以及 XX 同学说的「把专业里的硬骨头当成今天的雪山草地去啃」，都非常实在、很有共鸣。", False, False),
    ])

    # 环节五
    add_h2(doc, "环节五：扫码随机 5 题随堂检验 + 大屏实时排名互动（约 2–3 分钟）")
    add_cue(doc, "切换到幕三「长征史实与精神随堂测验与实时排名」（放映界面按 Q 键直达，或点击顶栏「随堂测验」）。确认左侧在「实时排行榜（管理员端）」标签页，右侧高对比度二维码清晰可见。如刚才有测试数据，提前点「清空排名」归零。")
    add_para(doc, [
        ("讨论到这里，大家对长征精神已经有了很多真诚的思考。为了把刚才看到的史实和细节真正记牢，我们用一个轻松的互动环节收尾——", False, False),
        ("请大家拿出手机微信或浏览器，扫描大屏幕右侧的二维码。", True, True),
    ])
    add_para(doc, [
        ("这个扫码页面是专门做的极速轻量答题端，填上你的姓名和小组后，系统会从 20 道长征党史题库里为每人", False, False),
        ("独立随机抽取 5 道题", True, False),
        ("，答完提交不仅手机上能马上看到得分和详尽史料解析，", False, False),
        ("大屏幕左侧的实时排行榜还会每 3 秒自动刷新，按得分高低和用时快慢实时排位！", True, True),
        ("我们给大家 1 分钟时间，看看今天谁能最快拿到满分。", False, False),
    ])
    add_cue(doc, "等待 45–60 秒，看着大屏前三名领奖台陆续更新，实时播报前几名同学的成绩与用时；随后扫一眼大屏最下方的「薄弱知识点实时统计」，挑正确率最低的 1 道题用 20 秒补充讲清史实背景（例如红五军团第 34 师断后、皎平渡 7 条木船、出发时约 3.3 万支枪等）。")
    add_para(doc, [
        ("恭喜排在前三位的同学！另外大家看大屏下方自动统计出来的这道易错题——「（读出屏幕正确率最低的那一题）」，正好借这个机会我们一起记住这个细节……", False, False),
    ])

    # 环节六
    add_h2(doc, "环节六：总结收尾与倡议（约 1 分钟）")
    add_cue(doc, "画面可停留在排行榜大屏，或切回纪录片第 6 幕结语画面（按 6 键）。最后可在管理员端点击「⬇ 导出 CSV」留存本次积极分子学习测验记录。")
    add_para(doc, [
        ("同学们，今天的专题讨论马上就要结束了。回顾整场活动，从一截刻着「长征记」的半截皮带，到 3D 沙盘上跨越 11 个省区的二万五千里行军，再到刚才各位同学结合自身学习生活谈出的感悟，我想大家都有一个共同的体会：", False, False),
    ])
    add_para(doc, [
        ("长征精神从来不是停留在展柜里的老物件，而是一种", False, False),
        ("在绝境中不丢信仰、在受挫时实事求是、在困难前敢于突围的行动力量。", True, True),
    ])
    add_para(doc, [
        ("习近平总书记说：", False, False),
        ("「每一代人有每一代人的长征路，每一代人都要走好自己的长征路。」", True, True),
        ("作为入党积极分子，向党组织靠拢不能只停留在思想汇报的字面上，更要体现在每一次攻克难题、每一次服务集体、每一次守住底线的具体行动中。希望今天的讨论能成为一个新的起点，我们一起脚踏实地，把属于我们这一代青年的长征路走稳、走实。", False, False),
    ])
    add_para(doc, [
        ("今天的长征精神专题讨论会到此结束，感谢各位同学的积极参与和真诚分享！", True, False),
    ])

    # 附：会前准备 30 秒清单
    add_h2(doc, "附：会前 30 秒检查清单（主持人自查）")
    chk = doc.add_table(rows=5, cols=2)
    chk.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(chk, "C6A972")
    chk_rows = [
        ("1. 拷贝展示文件", "U 盘拷入「铁血长征_3D战史数字纪录片_单文件离线版.html」到教室电脑，用 Edge/Chrome 双击打开（测试一下音响音量）。"),
        ("2. 清空彩排排名", "打开管理员页（https://conceal123456.github.io/long-march-exhibition/admin.html，口令 1934）或大屏幕三，点「清空排名」归零开场。"),
        ("3. 测试手机扫码", "开会前自己用手机 4G 扫一次屏幕二维码（指向 quiz.html），确认 3 秒内能上榜后再清空一次。"),
        ("4. 快捷键速记", "F11 全屏 ｜ Space 播放/暂停 ｜ 1–6 直达任意章 ｜ D 历史档案抽屉 ｜ Q 随堂测验与实时榜。会后点「导出 CSV」留存活动记录。"),
    ]
    for ci, h in enumerate(("检查项", "操作要点")):
        c = chk.rows[0].cells[ci]
        c.width = Cm(3.6) if ci == 0 else Cm(12.6)
        set_cell_shading(c, "8B1E24")
        set_cell_margins(c, 75, 75, 100, 100)
        p = c.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        set_run_font(p.add_run(h), "微软雅黑", 9.8, True, RGBColor(0xFA, 0xF6, 0xEE))
    for ri, (k, v) in enumerate(chk_rows, start=1):
        bg = "FCFBF8" if ri % 2 == 1 else "F7F3EC"
        for ci, val in enumerate((k, v)):
            c = chk.rows[ri].cells[ci]
            c.width = Cm(3.6) if ci == 0 else Cm(12.6)
            set_cell_shading(c, bg)
            set_cell_margins(c, 70, 70, 100, 100)
            p = c.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.38
            set_run_font(p.add_run(val), "微软雅黑", 9.5, bold=(ci == 0), color=(CRIMSON if ci == 0 else INK))

    doc.save(str(OUT_DOCX))
    print(f"Saved: {OUT_DOCX} ({OUT_DOCX.stat().st_size} bytes)")


if __name__ == "__main__":
    build()
