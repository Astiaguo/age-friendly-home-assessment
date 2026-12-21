"""Start an opt-in, temporary paired phone session on a trusted private Wi-Fi."""

import ipaddress
import secrets
import socket
import subprocess
import tempfile
import time
from pathlib import Path
from threading import Timer

import qrcode
import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, PlainTextResponse, Response
from starlette.middleware.trustedhost import TrustedHostMiddleware

from src.mobile import app as mobile


def paired_app(address, ticket):
    server = FastAPI(openapi_url=None)
    server.add_middleware(TrustedHostMiddleware, allowed_hosts=[address])
    expires = time.monotonic() + 3600
    session = secrets.token_urlsafe(32)

    @server.middleware("http")
    async def restrict(request: Request, call_next):
        if request.url.hostname != address or time.monotonic() >= expires:
            return PlainTextResponse("体验已结束，请在 Mac 上重新启动。", 403)
        if (
            request.method == "POST"
            and request.headers.get("origin") != f"http://{request.headers['host']}"
        ):
            return Response(status_code=403)
        if request.url.path != "/pair" and not secrets.compare_digest(
            request.cookies.get("home_session", "").encode(), session.encode()
        ):
            return PlainTextResponse("请扫描 Mac 上的配对二维码。", 403)
        result = await call_next(request)
        result.headers["Cache-Control"] = "no-store"
        result.headers["Referrer-Policy"] = "no-referrer"
        return result

    @server.get("/pair")
    def entry():
        return HTMLResponse("""<meta charset="utf-8"><meta name="viewport" content="width=device-width">
        <p>正在连接家中的 Mac…</p><script>
        const ticket=location.hash.slice(1);
        history.replaceState(null,'','/pair');
        fetch('/pair',{method:'POST',headers:{'X-Pair':ticket}}).then(r=>{
        if(r.ok)location.replace('/');else document.querySelector('p').textContent='配对失败，请重新扫码。'
        });</script>""")

    @server.post("/pair")
    async def pair(request: Request):
        if not secrets.compare_digest(
            request.headers.get("x-pair", "").encode(), ticket.encode()
        ):
            return Response(status_code=403)
        response = Response(status_code=204)
        response.set_cookie(
            "home_session", session, httponly=True, samesite="strict", max_age=3600
        )
        return response

    server.mount("/", mobile)
    return server


def main():
    address = subprocess.check_output(
        ["ipconfig", "getifaddr", "en0"], text=True
    ).strip()
    if not any(
        ipaddress.ip_address(address) in ipaddress.ip_network(cidr)
        for cidr in ("192.168.0.0/16", "10.0.0.0/8", "172.16.0.0/12")
    ):
        raise SystemExit("请先连接可信家庭 Wi-Fi。")
    ticket = secrets.token_urlsafe(32)
    with socket.socket() as sock, tempfile.TemporaryDirectory() as folder:
        sock.bind((address, 0))
        qr = Path(folder) / "手机体验.png"
        qrcode.make(f"http://{address}:{sock.getsockname()[1]}/pair#{ticket}").save(qr)
        print(
            "仅限可信家庭 Wi-Fi，HTTP 未加密。请勿分享二维码。有效期一小时，按 Control+C 停止。"
        )
        server = uvicorn.Server(
            uvicorn.Config(
                paired_app(address, ticket), access_log=False, proxy_headers=False
            )
        )

        def stop():
            server.should_exit = True

        timer = Timer(3600, stop)
        timer.daemon = True
        timer.start()
        try:
            subprocess.run(["open", str(qr)], check=True)
            server.run(sockets=[sock])
        finally:
            timer.cancel()


if __name__ == "__main__":
    main()
