#!/bin/zsh
set -eu
cd "${0:A:h}"
if [[ ! -x .venv/bin/python || ! -f frontend/dist/index.html ]]; then
  echo '请先按 README 安装依赖并构建前端。'
  exit 1
fi
cd backend
exec ../.venv/bin/python - <<'PY'
import socket
import threading
import webbrowser

import uvicorn

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    url = f"http://127.0.0.1:{sock.getsockname()[1]}/"

    class Preview(uvicorn.Server):
        async def startup(self, sockets=None):
            await super().startup(sockets=sockets)
            if self.started:
                print(f"长者友好家 · {url} · 按 Control+C 停止服务")
                threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()

    Preview(uvicorn.Config("src.mobile:app")).run(sockets=[sock])
PY
