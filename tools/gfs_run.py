#!/usr/bin/env python3
"""Que corrida do GFS usar agora, e se é mais recente do que a que está no site (só com a biblioteca padrão).

A GitHub Action corre de hora a hora e pergunta aqui se vale a pena publicar:
  python3 tools/gfs_run.py --publicado https://…/data/meteo/previsao/index.json   →  publicar=sim | publicar=nao
"""
import datetime as dt
import json
import sys
import time
import urllib.error
import urllib.request

STEP_H, AHEAD_H = 6, 72  # a previsão animada: de 6 em 6 h até +72 h
BASE = "https://nomads.ncep.noaa.gov/pub/data/nccf/com/gfs/prod/gfs.{day}/{cc:02d}/"
LAST_FILES = ("atmos/gfs.t{cc:02d}z.pgrb2.1p00.f{fh:03d}.idx", "atmos/gfs.t{cc:02d}z.pgrb2full.0p50.f{fh:03d}.idx",
              "wave/gridded/gfswave.t{cc:02d}z.global.0p25.f{fh:03d}.grib2.idx")
AGENT = {"User-Agent": "pulso-da-terra/1.0 (educational)"}


def candidates(now):
    """(corrida, hora de previsão mais próxima de agora), da corrida mais recente para a mais antiga."""
    base = now.replace(hour=now.hour - now.hour % 6, minute=0, second=0, microsecond=0)
    for k in range(5):
        run = base - dt.timedelta(hours=6 * k)
        yield run, int(min(24, max(3, round((now - run).total_seconds() / 3600 / 3) * 3)))


def valid_iso(run, fh):
    return (run + dt.timedelta(hours=fh)).strftime("%Y-%m-%dT%H:00Z")


def complete(run, fh):
    """A NOAA publica as horas por ordem: se a última que usamos já existe (tempo, chuva e ondas), está tudo."""
    for path in LAST_FILES:
        url = (BASE + path).format(day=run.strftime("%Y%m%d"), cc=run.hour, fh=fh + AHEAD_H)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT, method="HEAD"), timeout=20):
                pass
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):  # ainda não publicada
                return False
            raise
    return True


def pick(now, is_complete=complete):
    """A corrida completa mais recente (None se nenhuma)."""
    return next(((run, fh) for run, fh in candidates(now) if is_complete(run, fh)), None)


def is_news(choice, published):
    """O site tem outra corrida, outra hora «agora», ou uma previsão que ficou a meio?"""
    if choice is None:
        return False
    run, fh = choice
    frames = (published or {}).get("frames") or []
    if not frames:
        return True
    if published.get("run", "") > valid_iso(run, 0):
        return False  # o site já tem uma corrida mais recente
    return (published.get("run"), frames[0].get("valid")) != (valid_iso(run, 0), valid_iso(run, fh)) \
        or len(frames) < AHEAD_H // STEP_H + 1


def main(url):
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    choice = pick(now)
    try:
        req = urllib.request.Request(f"{url}?t={int(time.time())}", headers=AGENT)
        with urllib.request.urlopen(req, timeout=20) as r:
            published = json.load(r)
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
        published = None
    news = is_news(choice, published)
    print("NOAA:", f"{valid_iso(choice[0], 0)} +{choice[1]} h" if choice else "nenhuma corrida completa",
          "· site:", published and f"{published['run']} → {published['frames'][0]['valid']}", file=sys.stderr)
    print(f"publicar={'sim' if news else 'nao'}")


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--publicado") + 1])
