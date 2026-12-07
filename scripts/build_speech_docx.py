"""
将「铁血长征」数字展馆入党积极分子专题展示演讲稿生成规范、适合打印及上台朗读的 Word 文档 (.docx)。
"""

from pathlib import Path
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

ROOT = Path(__file__).resolve().parent.parent
OUT_DOCX = ROOT / "入党积极分子专题展示演讲稿.docx"

CRIMSON = RGBColor(0x8B, 0x1E, 0x24)
GOLD_DARK = RGBColor(0x7A, 0x56, 0x1A)
INK = RGBColor(0x1F, 0x23, 0x29)
MUTED = RGBColor(0x5A, 0x60, 0x6A)


def set_run_font(run, font_name="微软雅黑", size_pt=12, bold=False, color=INK):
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
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    pPr.append(shd)


def set_paragraph_left_border(paragraph, color_hex="8B1E24", sz="18", space="8"):
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'  <w:left w:val="single" w:sz="{sz}" w:space="{space}" w:color="{color_hex}"/>'
        f'</w:pBdr>'
    )
    pPr.append(pBdr)


def set_paragraph_bottom_border(paragraph, color_hex="C6A972", sz="8", space="4"):
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'  <w:bottom w:val="single" w:sz="{sz}" w:space="{space}" w:color="{color_hex}"/>'
        f'</w:pBdr>'
    )
    pPr.append(pBdr)


def set_cell_shading(cell, fill_hex):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tcPr.append(shd)


def set_cell_margins(cell, top=100, bottom=100, left=140, right=140):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'  <w:top w:w="{top}" w:type="dxa"/>'
        f'  <w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'  <w:left w:w="{left}" w:type="dxa"/>'
        f'  <w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)


def set_table_borders(table, color_hex="D6C7AE"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="6" w:space="0" w:color="{color_hex}"/>'
        f'  <w:bottom w:val="single" w:sz="6" w:space="0" w:color="{color_hex}"/>'
        f'  <w:left w:val="none"/>'
        f'  <w:right w:val="none"/>'
        f'  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E5DDD0"/>'
        f'  <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E5DDD0"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)


def add_page_number_field(run, field_name="PAGE"):
    fldChar1 = OxmlElement("w:fldChar")
    fldChar1.set(qn("w:fldCharType"), "begin")
    instrText = OxmlElement("w:instrText")
    instrText.set(qn("xml:space"), "preserve")
    instrText.text = f" {field_name} "
    fldChar2 = OxmlElement("w:fldChar")
    fldChar2.set(qn("w:fldCharType"), "separate")
    fldChar3 = OxmlElement("w:fldChar")
    fldChar3.set(qn("w:fldCharType"), "end")
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def add_section_heading(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.keep_with_next = True
    set_paragraph_left_border(p, color_hex="8B1E24", sz="24", space="8")
    set_paragraph_shading(p, "FAF5EE")
    r = p.add_run(text)
    set_run_font(r, "微软雅黑", 13.5, bold=True, color=CRIMSON)
    return p


def add_stage_cue(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.left_indent = Cm(0.25)
    p.paragraph_format.right_indent = Cm(0.25)
    p.paragraph_format.line_spacing = 1.35
    set_paragraph_shading(p, "F5F2EB")
    set_paragraph_left_border(p, color_hex="B8860B", sz="16", space="8")
    r_tag = p.add_run("【现场动作提示】")
    set_run_font(r_tag, "微软雅黑", 10, bold=True, color=GOLD_DARK)
    r_txt = p.add_run(text)
    set_run_font(r_txt, "微软雅黑", 10, bold=False, color=GOLD_DARK)
    return p


def add_speech_para(doc, segments, indent=True):
    """segments: list of (text, is_bold, is_crimson)"""
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(7)
    p.paragraph_format.line_spacing = 1.55
    if indent:
        p.paragraph_format.first_line_indent = Cm(0.85)
    for text, is_bold, is_crimson in segments:
        r = p.add_run(text)
        set_run_font(r, "微软雅黑", 11.5, bold=is_bold, color=(CRIMSON if is_crimson else INK))
    return p


def add_bullet_speech(doc, label, segments):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.7)
    p.paragraph_format.first_line_indent = Cm(-0.35)
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.5
    r_lbl = p.add_run(f"▪ {label}：")
    set_run_font(r_lbl, "微软雅黑", 11.5, bold=True, color=CRIMSON)
    for text, is_bold, is_crimson in segments:
        r = p.add_run(text)
        set_run_font(r, "微软雅黑", 11.5, bold=is_bold, color=(CRIMSON if is_crimson else INK))
    return p


def build_docx():
    doc = Document()

    # 页面设置：A4
    for sec in doc.sections:
        sec.page_width = Cm(21.0)
        sec.page_height = Cm(29.7)
        sec.top_margin = Cm(2.3)
        sec.bottom_margin = Cm(2.2)
        sec.left_margin = Cm(2.5)
        sec.right_margin = Cm(2.5)

        # 页眉
        hdr = sec.header
        hp = hdr.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        set_paragraph_bottom_border(hp, color_hex="D8C9AE", sz="4", space="3")
        hr = hp.add_run("「铁血长征」数字展馆 · 入党积极分子专题展示演讲稿")
        set_run_font(hr, "微软雅黑", 8.5, bold=False, color=MUTED)

        # 页脚页码
        ftr = sec.footer
        fp = ftr.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r1 = fp.add_run("第 ")
        set_run_font(r1, "微软雅黑", 9, False, MUTED)
        r_pg = fp.add_run()
        set_run_font(r_pg, "微软雅黑", 9, False, MUTED)
        add_page_number_field(r_pg, "PAGE")
        r2 = fp.add_run(" 页 / 共 ")
        set_run_font(r2, "微软雅黑", 9, False, MUTED)
        r_num = fp.add_run()
        set_run_font(r_num, "微软雅黑", 9, False, MUTED)
        add_page_number_field(r_num, "NUMPAGES")
        r3 = fp.add_run(" 页")
        set_run_font(r3, "微软雅黑", 9, False, MUTED)

    # 主标题
    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_before = Pt(0)
    p_title.paragraph_format.space_after = Pt(4)
    rt = p_title.add_run("「铁血长征」数字展馆现场展示演讲稿")
    set_run_font(rt, "微软雅黑", 20, bold=True, color=CRIMSON)

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.space_before = Pt(0)
    p_sub.paragraph_format.space_after = Pt(12)
    set_paragraph_bottom_border(p_sub, color_hex="C6A972", sz="12", space="6")
    rs = p_sub.add_run("入党积极分子专题汇报 · 3–5 分钟现场演说版（含操作提示与防翻车速查表）")
    set_run_font(rs, "微软雅黑", 10.5, bold=False, color=MUTED)

    # 概要信息表
    meta_tbl = doc.add_table(rows=3, cols=2)
    meta_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(meta_tbl, color_hex="C6A972")
    meta_rows = [
        ("适用场景", "入党积极分子培训班 / 党史学习教育微党课 / 专题汇报展示"),
        ("建议时长", "约 4 分 30 秒（可根据汇报时间灵活调整纪录片全播或选播 3 幕）"),
        ("三幕节奏", "① 实物展厅「食·衣·械」导览（约 1 分钟） → ② 3D 战史交互纪录片（约 2 分 20 秒） → ③ 手机扫码随机 5 题 + 大屏实时排名互动 + 结语（约 50 秒）"),
    ]
    for idx, (k, v) in enumerate(meta_rows):
        row = meta_tbl.rows[idx]
        c0, c1 = row.cells[0], row.cells[1]
        c0.width = Cm(3.2)
        c1.width = Cm(12.8)
        set_cell_shading(c0, "F7EFE4")
        set_cell_shading(c1, "FCFBF8")
        set_cell_margins(c0, 70, 70, 120, 120)
        set_cell_margins(c1, 70, 70, 120, 120)
        p0 = c0.paragraphs[0]
        p0.paragraph_format.space_after = Pt(0)
        r0 = p0.add_run(k)
        set_run_font(r0, "微软雅黑", 10, bold=True, color=CRIMSON)
        p1 = c1.paragraphs[0]
        p1.paragraph_format.space_after = Pt(0)
        r1 = p1.add_run(v)
        set_run_font(r1, "微软雅黑", 10, bold=False, color=INK)

    # 第一部分
    add_section_heading(doc, "一、开场导入：打破常规，从三件实物走进长征（约 30 秒）")
    add_stage_cue(doc, "大屏停留在「铁血长征 · 静态数字实物展厅」序厅画面，不急着点击播放按钮。")
    add_speech_para(doc, [("各位老师、各位同学，大家好！", True, False)], indent=True)
    add_speech_para(doc, [
        ("提到红军长征，很多同学脑海里最先浮现的可能是课本上的年份、地名，或是常规的汇报 PPT。这一次入党积极分子专题展示，我想换一种方式——", False, False),
        ("不做一张静态幻灯片，而是把一座「能看真实文物、能看 3D 地形沙盘、还能手机扫码实时排榜」的数字展馆搬到大家面前。", True, True),
    ])
    add_speech_para(doc, [
        ("在正式按下放映键之前，我想先请大家跟我一起看三件真实的博物馆馆藏：", False, False),
        ("红军在长征路上，究竟吃什么、穿什么、用什么打仗？", True, False),
    ])

    # 第二部分
    add_section_heading(doc, "二、第一幕：静态实物展厅导览——食、衣、械（约 50 秒）")
    add_stage_cue(doc, "向下滚动至「第一展区 · 食」，点击「展品 01 任弼时皮带」或「展品 02 半截皮带」弹出高清文物放大灯箱。")
    add_speech_para(doc, [
        ("首先看", False, False),
        ("「食」", True, True),
        ("。大家在屏幕上看到的不是示意图，而是中国共产党历史展览馆与四川博物院馆藏的真实文物实拍。左边这条皮带边缘留着一排清晰的刀口——1935 年红军翻过雪山、走进海拔 3,500 米以上的松潘草地，青稞炒面吃光、连野菜也找不到了，战士们只能把牛皮带剪成两寸小段，火烤去毛、铁锅熬汤。战士周广才忍着饥饿留下最后半截皮带，在背面刻下「长征记」，立誓要带它到延安见党中央。", False, False),
    ])
    add_stage_cue(doc, "关闭灯箱，继续向下滚动扫过「第二展区 · 衣」与「第三展区 · 械」。")
    add_speech_para(doc, [
        ("再看", False, False),
        ("「衣」和「械」", True, True),
        ("。中央红军从亚热带的江西瑞金出发，绝大多数战士身上只有单层灰粗布衣、脚上是一双走两三天就会磨穿的草鞋。翻越零下二十度的夹金山时，没有冲锋衣也没有登山靴，战士们把这种叫「脚马子」的简易铁齿绑在草鞋底下抓冰防滑；全军八万六千人出发时，长短枪加起来只有约三万三千支，型号杂乱、人均子弹不足百发，却要面对配备德械师、重炮与战机的数十万重兵围堵。", False, False),
    ])
    add_speech_para(doc, [
        ("看到这里，大家心里大概都会冒出一个问题：", False, False),
        ("条件悬殊到这种程度，这样一支平均年龄不到 20 岁——和在座各位刚好同龄的队伍，究竟是怎么走完二万五千里的？", True, True),
    ])

    # 第三部分
    add_section_heading(doc, "三、第二幕：放映 2.39:1 3D 战史交互纪录片（约 2 分 20 秒）")
    add_stage_cue(doc, "点击页面醒目的红色按钮「▶ 开启 3D 战史交互纪录片放映」。全片约 2 分 25 秒可全程自动播放；如时间紧张，可按键盘数字键 1–6 或 Space 键随时切换/暂停解说。")
    add_speech_para(doc, [
        ("接下来，请大家看我基于真实中国高程地理数据（DEM）搭建的 3D 战史交互纪录片。全片共分六幕，将", False, False),
        ("历史油画实景与立体战史沙盘交替推进", True, False),
        ("：", False, False),
    ])
    add_stage_cue(doc, "若现场全程自动放映，下面三段可省略、让片内专业旁白与画面直接呈现；若需压缩时长或人工串讲，可重点切至以下 3 个高潮瞬间：")

    add_bullet_speech(doc, "血战湘江（按键 2）", [
        ("大家看左侧真实湘桂地形上，湘军、桂军、中央军三十万重兵从三面合围，右侧等比兵力矩阵里每一个方格代表一千人。随着五昼夜激战推进，八十六枚红格中有五十六枚逐排熄灭——", False, False),
        ("中央红军从 8.6 万锐减至 3 万余人，但革命火种没有熄灭。", True, False),
    ])
    add_bullet_speech(doc, "遵义转折与四渡赤水（按键 3）", [
        ("遵义会议确立正确领导后，画面由油画切入赤水河谷 3D 沙盘。", False, False),
        ("三万红军在敌我 1 比 13.3 的悬殊比例下四次飞渡、声东击西", True, False),
        ("，把四十万重兵彻底甩在乌江北岸，随后巧渡金沙江跳出包围圈。", False, False),
    ])
    add_bullet_speech(doc, "飞夺泸定桥与雪山草地（按键 4 / 5）", [
        ("从一昼夜急行二百四十里、二十二名勇士攀爬 103.67 米的十三根光秃铁索，到单衣草鞋翻越 4,114 米的夹金山——每一组冰冷的数字背后，都是意志力对生理极限的突破。", False, False),
    ])

    # 第四部分
    add_section_heading(doc, "四、第三幕：扫码随机 5 题随堂互动、大屏实时排名与结语（约 50 秒）")
    add_stage_cue(doc, "纪录片播完自动跳转至「长征史实与精神随堂测验与实时排名」大屏（或按 Q 键直达），右侧展示极速扫码二维码，左侧实时显示管理员端排行榜。")
    add_speech_para(doc, [
        ("整套作品目前已经部署上线。现在屏幕右侧就是本场展示的", False, False),
        ("随堂测验专用二维码", True, True),
        ("——各位老师、同学可以拿出手机微信或浏览器直接扫一扫。手机端是一个专门剥离了 3D 资源、压缩后仅约 14KB 的极速独立答题页面，扫码即开且只呈现答题界面：大家填入姓名后，系统会从 20 道核准长征党史题库中为你", False, False),
        ("独立随机抽取 5 道题", True, False),
        ("；提交后手机端立刻显示个人得分、实时名次与详尽史料解析，", False, False),
        ("同时教室左侧大屏的管理员端排行榜会每 3 秒自动刷新，按得分高低与答题用时实时排位！", True, True),
    ])
    add_stage_cue(doc, "停顿 10–15 秒邀请老师和同学扫码作答，观察左侧实时榜陆续跳出前几名成绩，可顺势结合下方「薄弱知识点统计」点评一道易错题。")
    add_speech_para(doc, [
        ("最后，我想用今天整理史料时最触动我的一组对比作为结语：", False, False),
    ])
    add_speech_para(doc, [
        ("当年夜渡于都河、攀爬泸定桥、翻越夹金山的红军普通战士，", False, False),
        ("平均年龄不到 20 岁", True, True),
        ("——他们和今天的我们一样年轻，同样热爱生活、向往未来；不同的是，在国家危亡的关头，他们把青春压在了信仰的天平上，用双脚走出了中国革命的新天地。", False, False),
    ])
    add_speech_para(doc, [
        ("习近平总书记说：", False, False),
        ("「每一代人有每一代人的长征路，每一代人都要走好自己的长征路。」", True, True),
        ("作为一名入党积极分子，制作这座数字展馆不仅是一次技术实践，更是一次向同龄先辈的致敬与对话。未来的科研、学习与服务社会之路，我将接过这束火炬，脚踏实地走好属于我们这一代青年的长征路。", False, False),
    ])
    add_speech_para(doc, [
        ("我的展示到此结束，感谢各位老师和同学的聆听！欢迎大家继续扫码冲击排行榜。", True, False),
    ])

    # 附录：现场防翻车操作速查表
    add_section_heading(doc, "附：现场演示防翻车操作速查表（仅汇报人自查，不上台朗读）")

    chk_tbl = doc.add_table(rows=6, cols=2)
    chk_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(chk_tbl, color_hex="C6A972")
    headers = ("场景 / 事项", "网址、口令与一键应急步骤")
    rows_data = [
        ("主展馆线上地址", "https://conceal123456.github.io/long-march-exhibition/"),
        ("学生扫码独立答题页\n（约 34KB / gzip 14KB）", "https://conceal123456.github.io/long-march-exhibition/quiz.html\n仅包含答题流程，严格无其它路由入口。"),
        ("管理员端实时排名后台", "https://conceal123456.github.io/long-march-exhibition/admin.html\n默认管理员口令：1934（课前彩排完毕可点「清空本场排名」清零开场；支持一键导出 CSV 成绩单）。"),
        ("教室手机扫外网较慢\n（终极 0 延迟兜底）", "让电脑与同学手机连同一 WiFi 或开电脑热点，双击项目目录中的「启动课堂极速扫码服务.bat」，浏览器会自动打开局域网地址（http://电脑IP:8088/），全班扫码毫秒级打开并实时上榜。"),
        ("纯断网兜底与快捷键", "无网时直接双击 dist/铁血长征_3D战史数字纪录片_单文件离线版.html 完整离线放映。\n放映快捷键：Space 播放/暂停 ｜ ← / → 上下章 ｜ 1–6 直达任意章 ｜ D 历史档案抽屉 ｜ Q 随堂测验与实时榜 ｜ F 全屏。"),
    ]

    # Header row
    for ci, text in enumerate(headers):
        cell = chk_tbl.rows[0].cells[ci]
        set_cell_shading(cell, "8B1E24")
        set_cell_margins(cell, 90, 90, 120, 120)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(text)
        set_run_font(r, "微软雅黑", 10, bold=True, color=RGBColor(0xFA, 0xF6, 0xEE))

    for ri, (k, v) in enumerate(rows_data, start=1):
        c0, c1 = chk_tbl.rows[ri].cells[0], chk_tbl.rows[ri].cells[1]
        c0.width = Cm(4.2)
        c1.width = Cm(11.8)
        bg = "FCFBF8" if ri % 2 == 1 else "F7F3EC"
        set_cell_shading(c0, bg)
        set_cell_shading(c1, bg)
        set_cell_margins(c0, 80, 80, 120, 120)
        set_cell_margins(c1, 80, 80, 120, 120)
        p0 = c0.paragraphs[0]
        p0.paragraph_format.space_after = Pt(0)
        p0.paragraph_format.line_spacing = 1.35
        r0 = p0.add_run(k)
        set_run_font(r0, "微软雅黑", 9.5, bold=True, color=CRIMSON)
        p1 = c1.paragraphs[0]
        p1.paragraph_format.space_after = Pt(0)
        p1.paragraph_format.line_spacing = 1.4
        r1 = p1.add_run(v)
        set_run_font(r1, "微软雅黑", 9.5, bold=False, color=INK)

    doc.save(str(OUT_DOCX))
    print(f"Saved Word document: {OUT_DOCX} ({OUT_DOCX.stat().st_size} bytes)")


if __name__ == "__main__":
    build_docx()
