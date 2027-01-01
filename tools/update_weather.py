#!/usr/bin/env python3
"""Descarrega do modelo GFS da NOAA (grelha global de 1°) o vento a 10 m, a pressão ao nível do mar,
a precipitação, a nebulosidade total e a temperatura a 2 m, e grava-os de forma compacta em data/meteo/gfs.json. Do modelo de ondas GFS-Wave
(WaveWatch III, 0,25°) guarda a altura, a direção e o período das ondas em data/meteo/waves.json (grelha de 0,5°).

Para a previsão animada (modo «Previsão» da linha do tempo) grava também as horas seguintes, de 6 em 6 horas
até +72 h, em data/meteo/previsao/ (gfs-FFF.json e ondas-FFF.json, com um index.json que as lista).

Uso:  .venv/bin/python tools/update_weather.py      (precisa de pygrib e numpy; --sem-previsao só faz a hora atual)

Procura também as grandes tempestades das latitudes médias (tools/storms.py) nas análises dos últimos 10 dias e na
previsão, e grava os trajetos em data/meteo/tempestades.json.

Os dados da NOAA são de domínio público. O GFS corre 4 vezes por dia (00, 06, 12 e 18 UTC) e fica
disponível cerca de 4 a 5 horas depois; este programa escolhe a corrida mais recente e o prazo de
previsão mais próximo da hora atual.
"""
import base64
import datetime as dt
import json
import os
import shutil
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pygrib

import storms

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
METEO = os.path.join(ROOT, "data", "meteo")
OUT = os.path.join(METEO, "gfs.json")
WAVE_OUT = os.path.join(METEO, "waves.json")
FORECAST_DIR = os.path.join(METEO, "previsao")
FORECAST_STEP_H = 6
FORECAST_HOURS = 72
STORMS_OUT = os.path.join(METEO, "tempestades.json")
STORMS_CACHE = os.path.join(ROOT, ".cache", "depressoes.json")  # só para não repetir descarregamentos no computador local
STORM_DAYS = 10
# Arquivo público da NOAA na AWS: deixa descarregar só os campos precisos de cada ficheiro
ARCHIVE = "https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{day}/{cc:02d}/atmos/gfs.t{cc:02d}z.pgrb2.1p00.f000"

FILTER = ("https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_1p00.pl?file=gfs.t{cc:02d}z.pgrb2.1p00.f{fh:03d}"
          "&var_UGRD=on&var_VGRD=on&var_PRMSL=on&var_PRATE=on&var_TCDC=on&var_TMP=on&var_GUST=on"
          "&lev_10_m_above_ground=on&lev_2_m_above_ground=on&lev_mean_sea_level=on&lev_surface=on&lev_entire_atmosphere=on"
          "&dir=%2Fgfs.{day}%2F{cc:02d}%2Fatmos")
# Chuva e neve numa grelha mais fina: as frentes são faixas estreitas, que a 1° ficam aos quadrados
RAIN_FILTER = ("https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p50.pl?file=gfs.t{cc:02d}z.pgrb2full.0p50.f{fh:03d}"
               "&var_PRATE=on&var_CSNOW=on&lev_surface=on&dir=%2Fgfs.{day}%2F{cc:02d}%2Fatmos")
WAVE_FILTER = ("https://nomads.ncep.noaa.gov/cgi-bin/filter_gfswave.pl?file=gfswave.t{cc:02d}z.global.0p25.f{fh:03d}.grib2"
               "&var_HTSGW=on&var_DIRPW=on&var_PERPW=on&lev_surface=on&dir=%2Fgfs.{day}%2F{cc:02d}%2Fwave%2Fgridded")


def fetch(url, tries=3, byte_range=None):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "pulso-da-terra/1.0 (educational)", **({"Range": f"bytes={byte_range}"} if byte_range else {})})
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


def valid_iso(run, fh):
    return (run + dt.timedelta(hours=fh)).strftime("%Y-%m-%dT%H:00Z")


def read_grib(raw, tmp_path, names):
    """Os campos pedidos de um GRIB, de norte para sul. `names` mapeia shortName → nome curto.
    A chuva e as nuvens vêm também em média das últimas horas: prefere-se o valor à hora certa, como a pressão."""
    with open(tmp_path, "wb") as f:
        f.write(raw)
    fields, instant = {}, set()
    try:
        with pygrib.open(tmp_path) as grbs:
            for g in grbs:
                name = names.get(g.shortName) or names.get(g.shortName.upper()) or names.get(g.shortName.lower())
                now = g.stepType == "instant"
                if name and (name not in fields or (now and name not in instant)):
                    if now:
                        instant.add(name)
                    vals = np.ma.filled(np.ma.asarray(g.values, dtype=np.float64), np.nan)
                    lats = g.latlons()[0][:, 0]
                    if lats[0] < lats[-1]:  # garantir norte → sul
                        vals = vals[::-1]
                    fields[name] = vals
    finally:
        os.remove(tmp_path)
    return fields


GFS_NAMES = {"UGRD": "u", "VGRD": "v", "PRMSL": "p", "PRATE": "r", "TCDC": "c",
             "10u": "u", "10v": "v", "prmsl": "p", "prate": "r", "tcc": "c", "2t": "t", "gust": "g"}


def encode_gfs(raw, run, fh):
    """Vento, pressão e chuva de um GRIB do GFS 1° → o JSON compacto que a app lê."""
    fields = read_grib(raw, OUT + f".{fh:03d}.grb2", GFS_NAMES)
    fields = {k: np.roll(v, 180, axis=1) for k, v in fields.items()}  # longitudes −180 … 179
    missing = {"u", "v", "p"} - set(fields)
    if missing:
        raise ValueError(f"faltam campos no ficheiro GFS: {missing}")
    ny, nx = fields["u"].shape
    out = {
        "source": "NOAA GFS 1° (domínio público)",
        "run": run.strftime("%Y-%m-%dT%H:00Z"),
        "valid": valid_iso(run, fh),
        "fh": fh,
        "nx": nx, "ny": ny, "lon0": -180, "lat0": 90, "d": 1,
        # u, v: m/s × 2 em int8 · p: hPa × 10 − 10000 em int16 · r: mm/h em escala log (uint8) · c: nebulosidade em % (uint8)
        # t: temperatura a 2 m, (°C + 90) × 1,7 em uint8 (passos de ~0,6 °C)
        "u": b64(np.clip(np.round(fields["u"] * 2), -127, 127).astype(np.int8)),
        "v": b64(np.clip(np.round(fields["v"] * 2), -127, 127).astype(np.int8)),
        "p": b64(np.clip(np.round(fields["p"] / 10 - 10000), -32767, 32767).astype("<i2")),
    }
    if "r" in fields:
        mmh = np.clip(fields["r"], 0, None) * 3600
        out["r"] = b64(np.clip(np.round(np.log2(1 + mmh * 10) * 25), 0, 255).astype(np.uint8))
    if "t" in fields:
        out["t"] = b64(np.clip(np.round((fields["t"] - 273.15 + 90) * 1.7), 0, 255).astype(np.uint8))
    if "c" in fields:
        out["c"] = b64(np.clip(np.round(np.nan_to_num(fields["c"])), 0, 100).astype(np.uint8))
    return out, fields


def add_rain(out, run, fh):
    """Troca a chuva de 1° pela de 0,5°, com a neve à parte. Se falhar, fica a de 1°."""
    try:
        raw = fetch(RAIN_FILTER.format(cc=run.hour, fh=fh, day=run.strftime("%Y%m%d")))
        if raw[:4] != b"GRIB":
            raise ValueError("ficheiro indisponível")
        fields = read_grib(raw, OUT + f".chuva.{fh:03d}.grb2", {"prate": "r", "csnow": "s"})
        mmh = np.clip(np.nan_to_num(fields["r"]), 0, None) * 3600
        q = np.clip(np.round(np.log2(1 + mmh * 10) * 12), 0, 127).astype(np.uint8)
        q[mmh < 0.1] = 0
        if "s" in fields:
            q[(q > 0) & (np.nan_to_num(fields["s"]) > 0.5)] |= 128
        q = np.roll(q, q.shape[1] // 2, axis=1)  # longitudes −180 … 179,5
    except Exception as e:  # noqa: BLE001 — a chuva fina não pode impedir o resto
        print(f"  chuva a 0,5° (+{fh} h): {str(e)[:100]}; fica a de 1°", file=sys.stderr)
        return
    # v: 7 bits com log2(1 + 10 × mm/h) × 12 (0 = menos de 0,1 mm/h) e o bit mais alto a 1 se for neve
    out["rain"] = {"nx": q.shape[1], "ny": q.shape[0], "d": 180 / (q.shape[0] - 1), "v": b64(q)}
    out.pop("r", None)


WAVE_NAMES = {"swh": "h", "htsgw": "h", "dirpw": "d", "perpw": "t"}


def encode_waves(raw, run, fh):
    """Ondas: altura significativa (m), direção de onde vêm (°) e período (s), reamostradas a 0,5°."""
    fields = read_grib(raw, WAVE_OUT + f".{fh:03d}.grb2", WAVE_NAMES)
    half = {}
    for k, v in fields.items():
        v = v[::2, ::2]  # 0,25° → 0,5°
        half[k] = np.roll(v, v.shape[1] // 2, axis=1)  # longitudes −180 … 179,5
    fields = half
    if set(fields) != {"h", "d", "t"}:
        raise ValueError(f"faltam campos de ondas {set('hdt') - set(fields)}")
    sea = np.isfinite(fields["h"])
    h = np.where(sea, np.clip(np.round(fields["h"] * 10), 0, 254), 255).astype(np.uint8)  # 255 = terra
    d = np.where(sea, np.round(np.nan_to_num(fields["d"]) / 360 * 256) % 256, 0).astype(np.uint8)
    t = np.where(sea, np.clip(np.round(np.nan_to_num(fields["t"]) * 4), 0, 254), 0).astype(np.uint8)
    ny, nx = h.shape
    out = {
        "source": "NOAA GFS-Wave / WaveWatch III, 0,5° (domínio público)",
        "run": run.strftime("%Y-%m-%dT%H:00Z"),
        "valid": valid_iso(run, fh),
        "fh": fh,
        "nx": nx, "ny": ny, "lon0": -180, "lat0": 90, "d": 0.5,
        # h: metros × 10 (255 = terra) · dir: graus × 256/360 (de onde vêm) · t: segundos × 4
        "h": b64(h), "dir": b64(d), "t": b64(t),
    }
    return out, fields


def write_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    os.replace(tmp, path)


def wave_raw(run, fh):
    raw = fetch(WAVE_FILTER.format(cc=run.hour, fh=fh, day=run.strftime("%Y%m%d")))
    return raw if raw[:4] == b"GRIB" else None


def epoch_h(t):
    return (t - dt.datetime(1970, 1, 1)).total_seconds() / 3600


def analysis(t, wanted):
    """Campos da análise (f000) da corrida `t`, só com os que se pedem: {("PRMSL", "mean sea level"): "p", …}."""
    url = ARCHIVE.format(day=t.strftime("%Y%m%d"), cc=t.hour)
    rows = [r.split(":") for r in fetch(url + ".idx").decode().splitlines()]
    out = {}
    for i, r in enumerate(rows):
        name = wanted.get((r[3], r[4]))
        if name:
            end = str(int(rows[i + 1][1]) - 1) if i + 1 < len(rows) else ""
            g = pygrib.fromstring(fetch(url, byte_range=f"{r[1]}-{end}"))
            vals, lats = np.ma.filled(np.ma.asarray(g.values, dtype=np.float64), np.nan), g.latlons()[0][:, 0]
            out[name] = np.roll(vals[::-1] if lats[0] < lats[-1] else vals, 180, axis=1)
    missing = set(wanted.values()) - set(out)
    if missing:
        raise ValueError(f"faltam campos na análise de {t:%d %HZ}: {missing}")
    return out


class StormFinder:
    """Junta as depressões de cada hora (análises e previsão) e grava as grandes tempestades."""
    FIELDS = {("PRMSL", "mean sea level"): "p", ("UGRD", "10 m above ground"): "u", ("VGRD", "10 m above ground"): "v", ("GUST", "surface"): "g"}
    TERRAIN = {("LAND", "surface"): "land", ("HGT", "surface"): "height"}
    VERSION = 1  # muda quando o critério das depressões mudar, para deitar fora o que está guardado

    def __init__(self, run):
        self.run, self.hours = run, {}
        terrain = analysis(run, self.TERRAIN)
        self.height, self.people = terrain["height"], storms.inhabited(terrain["land"], terrain["height"])
        self.pool = ThreadPoolExecutor(1)
        self.analyses = self.pool.submit(self.past)  # vai descarregando enquanto se faz a previsão

    def lows(self, f):
        return storms.find_lows(f["p"] / 100, f["u"], f["v"], self.height, f["g"], self.people)

    def add(self, t, fields):
        self.hours[epoch_h(t)] = self.lows(fields)

    def past(self):
        """Análises dos últimos dias, de 6 em 6 h, até à corrida atual."""
        try:
            with open(STORMS_CACHE) as f:
                saved = json.load(f)
            saved = saved["hours"] if saved["version"] == self.VERSION else {}
        except (OSError, ValueError, KeyError):
            saved = {}
        times = [self.run - dt.timedelta(hours=6 * k) for k in range(STORM_DAYS * 4 + 1)]

        def one(t):
            key = str(int(epoch_h(t)))
            try:
                return key, saved.get(key) or self.lows(analysis(t, self.FIELDS))
            except Exception as e:  # noqa: BLE001 — uma hora em falta não estraga o trajeto
                print(f"  tempestades: análise de {t:%d %HZ} indisponível: {str(e)[:80]}", file=sys.stderr)
                return key, None
        with ThreadPoolExecutor(8) as ex:
            got = {k: v for k, v in ex.map(one, times) if v}
        if len(got) < len(times) * 0.8:
            raise ValueError(f"só {len(got)} de {len(times)} análises")
        os.makedirs(os.path.dirname(STORMS_CACHE), exist_ok=True)
        write_json(STORMS_CACHE, {"version": self.VERSION, "hours": got})
        return {float(k): v for k, v in got.items()}

    def save(self):
        self.hours = {**self.hours, **self.analyses.result()}
        found = storms.big_storms(storms.track(sorted(self.hours.items())), epoch_h(self.run))
        write_json(STORMS_OUT, {"source": "NOAA GFS 1° (domínio público)", "run": self.run.strftime("%Y-%m-%dT%H:00Z"), "storms": found})
        print(f"Tempestades: {len(found)} em {len(self.hours)} horas → {STORMS_OUT} ({os.path.getsize(STORMS_OUT) // 1024} KB)")


def update_forecast(run, fh0, finder=None):
    """As horas seguintes da mesma corrida, de 6 em 6 h, para a previsão animada (data/meteo/previsao/)."""
    tmp_dir = FORECAST_DIR + ".tmp"
    shutil.rmtree(tmp_dir, ignore_errors=True)
    os.makedirs(tmp_dir)
    frames = [{"fh": fh0, "valid": valid_iso(run, fh0), "gfs": "../gfs.json",
               "ondas": "../waves.json" if os.path.exists(WAVE_OUT) else None}]
    for fh in range(fh0 + FORECAST_STEP_H, fh0 + FORECAST_HOURS + 1, FORECAST_STEP_H):
        raw = fetch(FILTER.format(cc=run.hour, fh=fh, day=run.strftime("%Y%m%d")))
        if raw[:4] != b"GRIB":
            print(f"  previsão: +{fh} h ainda não disponível; fico por aqui", file=sys.stderr)
            break
        frame = {"fh": fh, "valid": valid_iso(run, fh), "gfs": f"gfs-{fh:03d}.json", "ondas": None}
        gfs, fields = encode_gfs(raw, run, fh)
        if finder:
            finder.add(run + dt.timedelta(hours=fh), fields)
        add_rain(gfs, run, fh)
        write_json(os.path.join(tmp_dir, frame["gfs"]), gfs)
        try:
            wraw = wave_raw(run, fh)
            if wraw:
                waves, _ = encode_waves(wraw, run, fh)
                frame["ondas"] = f"ondas-{fh:03d}.json"
                write_json(os.path.join(tmp_dir, frame["ondas"]), waves)
        except Exception as e:  # noqa: BLE001 — as ondas não podem impedir o resto
            print(f"  previsão: ondas +{fh} h com erro: {str(e)[:100]}", file=sys.stderr)
        frames.append(frame)
        time.sleep(0.5)  # a NOAA pede para não fazer pedidos em rajada
    write_json(os.path.join(tmp_dir, "index.json"), {
        "source": "NOAA GFS 1° e GFS-Wave 0,5° (domínio público)",
        "run": run.strftime("%Y-%m-%dT%H:00Z"), "step_h": FORECAST_STEP_H, "frames": frames,
    })
    shutil.rmtree(FORECAST_DIR, ignore_errors=True)
    os.replace(tmp_dir, FORECAST_DIR)
    total = sum(os.path.getsize(os.path.join(FORECAST_DIR, f)) for f in os.listdir(FORECAST_DIR)) // 1024
    print(f"Previsão: {len(frames)} horas até +{frames[-1]['fh']} h → {FORECAST_DIR} ({total} KB)")


def main(forecast=True):
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    run, fh, raw = latest_grib(now)
    os.makedirs(METEO, exist_ok=True)
    out, fields = encode_gfs(raw, run, fh)
    add_rain(out, run, fh)
    write_json(OUT, out)
    p = fields["p"] / 100
    print(f"GFS {out['run']} +{fh} h (válido {out['valid']}) → {OUT} ({os.path.getsize(OUT) // 1024} KB) · "
          f"pressão {np.nanmin(p):.0f}–{np.nanmax(p):.0f} hPa · vento máx. {np.nanmax(np.hypot(fields['u'], fields['v'])) * 3.6:.0f} km/h")
    try:
        wraw = wave_raw(run, fh)
        if wraw:
            waves, wf = encode_waves(wraw, run, fh)
            write_json(WAVE_OUT, waves)
            print(f"Ondas {waves['run']} +{fh} h → {WAVE_OUT} ({os.path.getsize(WAVE_OUT) // 1024} KB) · "
                  f"altura máx. {np.nanmax(wf['h']):.1f} m")
        else:
            print("  ondas: ficheiro GFS-Wave indisponível para esta corrida", file=sys.stderr)
    except Exception as e:  # noqa: BLE001 — as ondas não podem impedir o vento/pressão
        print("  ondas: erro", str(e)[:120], file=sys.stderr)
    finder = None
    if forecast:
        try:
            finder = StormFinder(run)
            finder.add(run + dt.timedelta(hours=fh), fields)
        except Exception as e:  # noqa: BLE001 — as tempestades não podem impedir o resto
            print("  tempestades: erro", str(e)[:120], file=sys.stderr)
        try:
            update_forecast(run, fh, finder)
        except Exception as e:  # noqa: BLE001 — a previsão animada não pode impedir a hora atual
            print("  previsão: erro", str(e)[:120], file=sys.stderr)
        try:
            if finder:
                finder.save()
        except Exception as e:  # noqa: BLE001
            print("  tempestades: erro", str(e)[:120], file=sys.stderr)


if __name__ == "__main__":
    main(forecast="--sem-previsao" not in sys.argv)
