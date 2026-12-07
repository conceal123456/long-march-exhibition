@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动「铁血长征」课堂局域网极速扫码与实时排行榜服务...
python scripts\classroom_quiz_server.py
pause
