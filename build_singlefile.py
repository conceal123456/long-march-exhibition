"""将模块化源码与 assets/*.jpg 打包为完全独立的单文件离线 HTML（图片自动压缩并内嵌为 Base64）。"""
import base64
import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def read_text(name: str) -> str:
    return (ROOT / name).read_text(encoding="utf-8")


def encode_image_data_uri(img_path: Path) -> str:
    """将本地 JPG 转为优化后的 Base64 Data URI，保证单文件体积极致小巧且画面清晰。"""
    raw_bytes = img_path.read_bytes()
    try:
        from PIL import Image

        with Image.open(io.BytesIO(raw_bytes)) as im:
            im = im.convert("RGB")
            if im.width > 1280:
                ratio = 1280 / im.width
                im = im.resize((1280, int(im.height * ratio)), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            im.save(buf, format="JPEG", quality=82, optimize=True)
            data = buf.getvalue()
    except Exception:
        data = raw_bytes

    b64 = base64.b64encode(data).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


def inline_assets_in_data_js(js_code: str) -> str:
    """将 data.js 中的 ./assets/xx.jpg 替换为内嵌 Base64 Data URI。"""
    assets_dir = ROOT / "assets"
    embedded = 0

    def repl(match: re.Match) -> str:
        nonlocal embedded
        rel = match.group(1)
        img_file = assets_dir / rel
        if img_file.exists():
            embedded += 1
            return f'"{encode_image_data_uri(img_file)}"'
        return match.group(0)

    result = re.sub(r'"\./assets/([^"]+\.(?:jpg|jpeg|png|webp))"', repl, js_code, flags=re.IGNORECASE)
    print(f"Embedded {embedded} historical scene images as Base64.")
    return result


def main() -> None:
    html = read_text("index.html")
    css = read_text("style.css")
    js_files = ["data.js", "particles.js", "map.js", "app.js"]

    html = html.replace(
        '<link rel="stylesheet" href="./style.css" />',
        f"<style>\n{css}\n</style>",
    )

    for js_name in js_files:
        tag = f'<script src="./{js_name}"></script>'
        code = read_text(js_name)
        if js_name == "data.js":
            code = inline_assets_in_data_js(code)
        code = code.replace("</script>", "<\\/script>")
        if tag not in html:
            raise RuntimeError(f"Tag not found in index.html: {tag}")
        html = html.replace(tag, f"<script>\n{code}\n</script>")

    out_path = ROOT / "红军长征交互式数字展馆_单文件离线版.html"
    out_path.write_text(html, encoding="utf-8")
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"Built single-file offline bundle: {out_path} ({out_path.stat().st_size:,} bytes / {size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
