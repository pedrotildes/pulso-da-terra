#!/usr/bin/env python3
"""Descarrega do modelo GFS da NOAA (grelha global de 1°) o vento a 10 m, a pressão ao nível do mar
e a precipitação, e grava-os de forma compacta em data/meteo/gfs.json.

Uso:  .venv/bin/python tools/update_weather.py      (precisa de pygrib e numpy)

Os dados da NOAA são de domínio público. O GFS corre 4 vezes por dia (00, 06, 12 e 18 UTC) e fica
disponível cerca de 4 a 5 horas depois; este programa escolhe a corrida mais recente e o prazo de
previsão mais próximo da hora atual.
"""
import base64
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.request

import numpy as np
import pygrib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "meteo", "gfs.json")
FILTER = ("https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_1p00.pl?file=gfs.t{cc:02d}z.pgrb2.1p00.f{fh:03d}"
          "&var_UGRD=on&var_VGRD=on&var_PRMSL=on&var_PRATE=on"
          "&lev_10_m_above_ground=on&lev_mean_sea_level=on&lev_surface=on"
          "&dir=%2Fgfs.{day}%2F{cc:02d}%2Fatmos")


def fetch(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "pulso-da-terra/1.0 (educational)"})
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:  # corrida ainda não publicada
                return b""
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            print("  nova tentativa:", str(e)[:80], file=sys.stderr)
            time.sleep(5 * (i + 1))


def latest_grib(now):
    """Tenta as corridas mais recentes até encontrar uma disponível."""
    base = now.replace(minute=0, second=0, microsecond=0)
    base = base.replace(hour=base.hour - base.hour % 6)
    for k in range(5):
        run = base - dt.timedelta(hours=6 * k)
        hours = (now - run).total_seconds() / 3600
        fh = int(min(24, max(3, round(hours / 3) * 3)))
        url = FILTER.format(cc=run.hour, fh=fh, day=run.strftime("%Y%m%d"))
        data = fetch(url)
        if data[:4] == b"GRIB":
            return run, fh, data
        print(f"  corrida {run:%Y-%m-%d %HZ} ainda não disponível", file=sys.stderr)
    raise SystemExit("Nenhuma corrida GFS recente disponível.")


def b64(arr):
    return base64.b64encode(arr.tobytes()).decode("ascii")


def main():
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    run, fh, raw = latest_grib(now)
    tmp = OUT + ".grb2"
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(tmp, "wb") as f:
        f.write(raw)
    fields = {}
    with pygrib.open(tmp) as grbs:
        for g in grbs:
            name = {"UGRD": "u", "VGRD": "v", "PRMSL": "p", "PRATE": "r"}.get(g.shortName.upper()) or \
                   {"10u": "u", "10v": "v", "prmsl": "p", "prate": "r"}.get(g.shortName)
            if name and name not in fields:
                vals = np.asarray(g.values, dtype=np.float64)
                lats = g.latlons()[0][:, 0]
                if lats[0] < lats[-1]:  # garantir norte → sul
                    vals = vals[::-1]
                fields[name] = np.roll(vals, 180, axis=1)  # longitudes −180 … 179
    os.remove(tmp)
    missing = {"u", "v", "p"} - set(fields)
    if missing:
        raise SystemExit(f"Faltam campos no ficheiro GFS: {missing}")
    ny, nx = fields["u"].shape
    out = {
        "source": "NOAA GFS 1° (domínio público)",
        "run": run.strftime("%Y-%m-%dT%H:00Z"),
        "valid": (run + dt.timedelta(hours=fh)).strftime("%Y-%m-%dT%H:00Z"),
        "fh": fh,
        "nx": nx, "ny": ny, "lon0": -180, "lat0": 90, "d": 1,
        # u, v: m/s × 2 em int8 · p: hPa × 10 − 10000 em int16 · r: mm/h em escala log (uint8)
        "u": b64(np.clip(np.round(fields["u"] * 2), -127, 127).astype(np.int8)),
        "v": b64(np.clip(np.round(fields["v"] * 2), -127, 127).astype(np.int8)),
        "p": b64(np.clip(np.round(fields["p"] / 10 - 10000), -32767, 32767).astype("<i2")),
    }
    if "r" in fields:
        mmh = np.clip(fields["r"], 0, None) * 3600
        out["r"] = b64(np.clip(np.round(np.log2(1 + mmh * 10) * 25), 0, 255).astype(np.uint8))
    tmp_json = OUT + ".tmp"
    with open(tmp_json, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    os.replace(tmp_json, OUT)
    p = fields["p"] / 100
    print(f"GFS {out['run']} +{fh} h (válido {out['valid']}) → {OUT} ({os.path.getsize(OUT) // 1024} KB) · "
          f"pressão {p.min():.0f}–{p.max():.0f} hPa · vento máx. {np.hypot(fields['u'], fields['v']).max() * 3.6:.0f} km/h")


if __name__ == "__main__":
    main()
