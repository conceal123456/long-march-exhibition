# 铁血长征 · 数字长卷与 3D 战史交互纪录片 (1934–1936)

入党积极分子专题互动展馆，包含：

1. **水墨动态长卷**（诗引 / 序厅 / 实景 / 食 / 衣 / 械 / 影像与测验）：连续横向展卷，非整页翻转；包含水墨加载、视差、逐字书写的毛泽东《七律·长征》以及 9 件真实馆藏文物实拍。
2. **2.39:1 3D 战史交互纪录片**：基于 AWS Terrarium 真实高程数据的 3D 沙盘，与历史油画交替推进，含 6 段旁白与字级时间轴校准字幕。
3. **扫码随机 5 题测验 + 实时排行榜**：20 题核准题库；学生端为独立轻量页面，管理员端可查看排名。

## 线上地址
- 主展馆：https://conceal123456.github.io/long-march-exhibition/
- 学生扫码答题页：https://conceal123456.github.io/long-march-exhibition/quiz.html
- 管理员排名后台：https://conceal123456.github.io/long-march-exhibition/admin.html（默认口令 1934）

## 本地运行与构建
```bash
npm install
npm run dev       # 开发预览
npm run build     # 生成 dist/index.html、quiz.html、admin.html（均为单文件，离线可用）
```
构建后将 `dist/index.html` 复制为 `dist/铁血长征_3D战史数字纪录片_单文件离线版.html` 即为断网兜底版本。

## 课堂局域网兜底
双击 `启动课堂极速扫码服务.bat`（需 Python），手机与电脑连同一 WiFi 即可通过局域网地址扫码答题并实时排名。

## 目录说明
- `src/`：前端源码（`main.js` 主入口，`quiz-standalone.js` / `admin-standalone.js` 为独立页面入口；`styles/ink-scroll.css` 为水墨长卷与动态视差层）
- `src/assets/`：油画、文物图、DEM 贴图、旁白音频；`assets/longmarch/` 为公有领域历史影像与木刻版画，`assets/ink/` 为《富春山居图》局部与长卷素材说明，`assets/fonts/` 为《七律·长征》逐字书写所用开源毛笔字体（详见各自 `README.txt` 与 `OFL.txt`）
- `scripts/`：资源生成与质检脚本（DEM 烘焙、字幕/音频、Word 讲稿、QA）
- `入党积极分子专题展示演讲稿.md / .docx / .pdf`：现场演讲稿；Word 与 PDF 正文均为纯黑宋体、现场提示为楷体
- `preview/`：水墨长卷的桌面与手机端预览截图
