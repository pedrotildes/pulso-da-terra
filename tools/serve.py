#!/usr/bin/env python3
"""Servidor local para desenvolvimento: como `python3 -m http.server`, mas
- sem cache (o browser vê sempre a versão mais recente dos ficheiros);
- atualiza data/meteo/gfs.json (vento, pressão e chuva da NOAA) ao arrancar e depois de hora a hora,
  se o ficheiro tiver mais de 3 horas e o ambiente .venv (com pygrib) existir.
"""
import http.server
import os
import subprocess
import sys
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GFS = os.path.join(ROOT, "data", "meteo", "gfs.json")
VENV_PY = os.path.join(ROOT, ".venv", "bin", "python")


class Server(http.server.ThreadingHTTPServer):
    # A página pede dezenas de módulos ao mesmo tempo: uma fila maior evita ligações recusadas.
    request_queue_size = 128
    daemon_threads = True


class NoCache(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):  # menos ruído no terminal
        if not str(args[1] if len(args) > 1 else "").startswith("2"):
            super().log_message(fmt, *args)


def weather_loop():
    if not os.path.exists(VENV_PY):
        print("Aviso: sem .venv — o vento/pressão da NOAA não será atualizado (ver README).", file=sys.stderr)
        return
    while True:
        age = time.time() - os.path.getmtime(GFS) if os.path.exists(GFS) else 1e9
        if age > 3 * 3600:
            subprocess.run([VENV_PY, os.path.join(ROOT, "tools", "update_weather.py")], check=False)
        time.sleep(3600)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    threading.Thread(target=weather_loop, daemon=True).start()
    print(f"Pulso da Terra em http://localhost:{port}")
    Server(("127.0.0.1", port), NoCache).serve_forever()
