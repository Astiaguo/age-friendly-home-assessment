#!/bin/zsh
set -eu
cd "${0:A:h}/backend"
echo "Use trusted Wi-Fi only. HTTP is unencrypted. Avoid sensitive photos."
echo "Keep your Mac running. Close this window to end phone access."
exec ../.venv/bin/python phone.py
