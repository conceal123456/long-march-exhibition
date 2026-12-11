"""把现场讲稿 Markdown 生成黑色宋体 / 楷体、适合打印与上台朗读的 Word 文档。"""

from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parent.parent
SOURCE_MD = ROOT / "入党积极分子专题展示演讲稿.md"
OUT_DOCX = ROOT / "入党积极分子专题展示演讲稿.docx"

BLACK = RGBColor(0, 0, 0)
SONG = "宋体"
KAI = "楷体"
LATIN = "Times New Roman"
CODE = "Times New Roman"


def set_run_font(
    run,
    east_asia: str = SONG,
    size: float = 11.5,
    bold: bool = False,
    latin: str = LATIN,
    color: RGBColor = BLACK,
):
    """统一设置中英文字体，确保每个 run 都是纯黑。"""
    run.font.name = latin
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), east_asia)
    run._element.get_or_add_rPr().rFonts.set(qn("w:ascii"), latin)
    run._element.get_or_add_rPr().rFonts.set(qn("w:hAnsi"), latin)
    run.font.size = Pt(size)
    run.bold = bold
    run.font.color.rgb = color


def shade_paragraph(paragraph, fill_hex: str):
    p_pr = paragraph._p.get_or_add_pPr()
    p_pr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>'))


def paragraph_border(paragraph, side: str, color_hex="BFBFBF", sz="4", space="6"):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = p_pr.find(qn("w:pBdr"))
    if p_bdr is None:
        p_bdr = OxmlElement("w:pBdr")
        p_pr.append(p_bdr)
    node = OxmlElement(f"w:{side}")
    node.set(qn("w:val"), "single")
    node.set(qn("w:sz"), sz)
    node.set(qn("w:space"), space)
    node.set(qn("w:color"), color_hex)
    p_bdr.append(node)


def shade_cell(cell, fill_hex: str):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_pr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>'))


def set_cell_margins(cell, top=80, bottom=80, left=120, right=120):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_pr.append(
        parse_xml(
            f'<w:tcMar {nsdecls("w")}>'
            f'<w:top w:w="{top}" w:type="dxa"/>'
            f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
            f'<w:left w:w="{left}" w:type="dxa"/>'
            f'<w:right w:w="{right}" w:type="dxa"/>'
            f"</w:tcMar>"
        )
    )


def set_table_borders(table):
    tbl_pr = table._tbl.tblPr
    tbl_pr.append(
        parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            '  <w:top w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>'
            '  <w:bottom w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>'
            '  <w:left w:val="none"/>'
            '  <w:right w:val="none"/>'
            '  <w:insideH w:val="single" w:sz="3" w:space="0" w:color="D0D0D0"/>'
            '  <w:insideV w:val="single" w:sz="3" w:space="0" w:color="D0D0D0"/>'
            f"</w:tblBorders>"
        )
    )


def add_page_field(run):
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.append(begin)
    run._r.append(instr)
    run._r.append(separate)
    run._r.append(end)


def inline_runs(paragraph, text: str, size: float = 11.5, east_asia: str = SONG):
    """解析 **加粗**、`代码` 与 [文字](链接)，全部保持黑色。"""
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1", text)
    tokens = re.split(r"(\*\*[^*]+\*\*|`[^`]+`)", text)
    for token in tokens:
        if not token:
            continue
        if token.startswith("**") and token.endswith("**"):
            run = paragraph.add_run(token[2:-2])
            set_run_font(run, east_asia=east_asia, size=size, bold=True)
        elif token.startswith("`") and token.endswith("`"):
            run = paragraph.add_run(token[1:-1])
            set_run_font(run, east_asia=KAI, size=size - 0.5, latin=CODE)
        else:
            run = paragraph.add_run(token)
            set_run_font(run, east_asia=east_asia, size=size)


def add_section_heading(doc, text: str):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(15)
    p.paragraph_format.space_after = Pt(7)
    p.paragraph_format.keep_with_next = True
    paragraph_border(p, "bottom", color_hex="8C8C8C", sz="6", space="4")
    run = p.add_run(text)
    set_run_font(run, east_asia=SONG, size=14, bold=True)
    return p


def add_subheading(doc, text: str):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(9)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    set_run_font(run, east_asia=SONG, size=12, bold=True)
    return p


def add_body(doc, text: str):
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Cm(0.85)
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.62
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    inline_runs(p, text, size=11.5, east_asia=SONG)
    return p


def add_cue(doc, text: str):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.2)
    p.paragraph_format.right_indent = Cm(0.15)
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.keep_together = True
    shade_paragraph(p, "F2F2F2")
    paragraph_border(p, "left", color_hex="595959", sz="12", space="7")
    run = p.add_run(f"［现场提示］{text}")
    set_run_font(run, east_asia=KAI, size=10.5)
    return p


def add_bullet(doc, text: str, marker: str = "—"):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.75)
    p.paragraph_format.first_line_indent = Cm(-0.75)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.55
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    prefix = p.add_run(f"{marker} ")
    set_run_font(prefix, east_asia=SONG, size=10.5)
    inline_runs(p, text, size=10.8, east_asia=SONG)
    return p


def add_markdown_table(doc, rows: list[list[str]]):
    if not rows:
        return
    col_count = max(len(row) for row in rows)
    table = doc.add_table(rows=len(rows), cols=col_count)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True
    set_table_borders(table)
    for r_idx, row in enumerate(rows):
        for c_idx in range(col_count):
            cell = table.cell(r_idx, c_idx)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell)
            if r_idx == 0:
                shade_cell(cell, "EDEDED")
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.25
            value = row[c_idx] if c_idx < len(row) else ""
            inline_runs(p, value, size=9.3, east_asia=SONG)
            for run in p.runs:
                run.bold = bool(r_idx == 0)
                run.font.color.rgb = BLACK


def configure_document(doc: Document):
    for section in doc.sections:
        section.page_width = Cm(21.0)
        section.page_height = Cm(29.7)
        section.top_margin = Cm(2.3)
        section.bottom_margin = Cm(2.2)
        section.left_margin = Cm(2.6)
        section.right_margin = Cm(2.6)

    normal = doc.styles["Normal"]
    normal.font.name = LATIN
    normal.font.size = Pt(11.5)
    normal.font.color.rgb = BLACK
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), SONG)

    section = doc.sections[0]
    header_p = section.header.paragraphs[0]
    header_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    paragraph_border(header_p, "bottom", color_hex="D0D0D0", sz="4", space="2")
    header_run = header_p.add_run("「铁血长征」数字展馆 · 入党积极分子专题展示讲稿")
    set_run_font(header_run, east_asia=SONG, size=8.5)

    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r1 = footer_p.add_run("— 第 ")
    set_run_font(r1, east_asia=SONG, size=9)
    page_run = footer_p.add_run()
    set_run_font(page_run, east_asia=SONG, size=9)
    add_page_field(page_run)
    r2 = footer_p.add_run(" 页 —")
    set_run_font(r2, east_asia=SONG, size=9)


def add_title_block(doc: Document):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(5)
    run = p.add_run("「铁血长征」数字展馆")
    set_run_font(run, east_asia=SONG, size=22, bold=True)

    p2 = doc.add_paragraph()
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p2.paragraph_format.space_before = Pt(0)
    p2.paragraph_format.space_after = Pt(11)
    run2 = p2.add_run("入党积极分子专题展示讲稿")
    set_run_font(run2, east_asia=SONG, size=16, bold=False)

    p3 = doc.add_paragraph()
    p3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p3.paragraph_format.space_before = Pt(0)
    p3.paragraph_format.space_after = Pt(18)
    paragraph_border(p3, "bottom", color_hex="9A9A9A", sz="6", space="8")
    run3 = p3.add_run("现场演示版 · 约 4 分 40 秒 · 宋体 / 楷体印刷稿")
    set_run_font(run3, east_asia=KAI, size=10.5)


def add_meta_table(doc: Document):
    rows = [
        ("适用场景", "入党积极分子培训班 / 党史学习教育微党课 / 专题汇报展示"),
        ("建议时长", "约 4 分 40 秒，可按现场时间选播纪录片章节"),
        ("讲述基调", "克制、庄重、少用形容词；让文物、数字和画面自己说话"),
    ]
    table = doc.add_table(rows=len(rows), cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(table)
    for idx, (key, value) in enumerate(rows):
        c0, c1 = table.rows[idx].cells
        c0.width = Cm(3.0)
        c1.width = Cm(12.6)
        shade_cell(c0, "EDEDED")
        set_cell_margins(c0)
        set_cell_margins(c1)
        p0 = c0.paragraphs[0]
        p0.paragraph_format.space_after = Pt(0)
        r0 = p0.add_run(key)
        set_run_font(r0, east_asia=SONG, size=9.8, bold=True)
        p1 = c1.paragraphs[0]
        p1.paragraph_format.space_after = Pt(0)
        r1 = p1.add_run(value)
        set_run_font(r1, east_asia=SONG, size=9.8)


def parse_and_build(doc: Document):
    lines = SOURCE_MD.read_text(encoding="utf-8").splitlines()
    table_buffer: list[list[str]] = []

    def flush_table():
        nonlocal table_buffer
        if table_buffer:
            add_markdown_table(doc, table_buffer)
            table_buffer = []
            spacer = doc.add_paragraph()
            spacer.paragraph_format.space_after = Pt(2)
            spacer.paragraph_format.line_spacing = 0.8

    for raw in lines:
        line = raw.rstrip()
        if line.startswith("|"):
            cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
            if all(re.fullmatch(r":?-{2,}:?", cell or "") for cell in cells):
                continue
            table_buffer.append(cells)
            continue
        flush_table()

        if not line or line == "---":
            continue
        if line.startswith("# "):
            continue
        if line.startswith("> "):
            continue
        if line.startswith("## "):
            add_section_heading(doc, line[3:].strip())
            continue
        if line.startswith("### "):
            add_subheading(doc, line[4:].strip())
            continue

        cue_match = re.fullmatch(r"\*\*\[动作：(.+)\]\*\*", line)
        if cue_match:
            add_cue(doc, cue_match.group(1).strip())
            continue
        if re.match(r"^(?:-|\*)\s+", line):
            add_bullet(doc, re.sub(r"^(?:-|\*)\s+", "", line))
            continue
        numbered = re.match(r"^(\d+)\.\s+(.+)$", line)
        if numbered:
            add_bullet(doc, numbered.group(2), marker=f"{numbered.group(1)}.")
            continue

        add_body(doc, line)

    flush_table()


def main():
    doc = Document()
    configure_document(doc)
    add_title_block(doc)
    add_meta_table(doc)
    parse_and_build(doc)
    doc.save(OUT_DOCX)
    print(f"Saved {OUT_DOCX}")


if __name__ == "__main__":
    main()
