#!/bin/zsh
set -eu
cd "${0:A:h}/backend"
echo "仅在可信家庭 Wi-Fi 使用。手机与 Mac 间为未加密 HTTP，请避免敏感照片。"
echo "请保持 Mac 运行。关闭本窗口将停止手机访问。"
exec ../.venv/bin/python phone.py
