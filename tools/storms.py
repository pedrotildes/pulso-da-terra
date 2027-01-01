"""Encontra e segue as depressões das latitudes médias (tempestades extratropicais) nas grelhas do GFS.

Só usa numpy, para se poder testar sem a NOAA. Todas as grelhas vão de norte para sul e de −180 a 179°.
Uma tempestade é um mínimo de pressão que se mantém de umas horas para as outras, com o vento mais forte à sua volta.
"""
import numpy as np

LAT_MIN, LAT_MAX = 30, 75  # abaixo: trópicos; acima e sobre gelo alto a pressão ao nível do mar é pouco fiável
SEP_KM = 800  # dois centros mais próximos do que isto contam como a mesma depressão
WIND_KM = 1100  # até onde se procura o vento de uma depressão
DEPTH_MIN = 6  # hPa abaixo da média da pressão à volta (a SEP_KM)
SPEED_MAX = 130  # km/h: um centro que «salte» mais do que isto é outra depressão
KT = 1.943844
KMH = 3.6

# O que conta como «grande tempestade» (calibrado com 12 dias de análises de dezembro de 2026: cerca de 3 por semana no mundo).
# A grelha de 1° suaviza os extremos: o vento real em sítios expostos pode ser maior.
WIND_KT = (64, 80)  # vento médio em qualquer lado: 119 km/h (força de furacão, como nos ciclones tropicais) e 148 km/h
LAND_GUST = (110, 130)  # rajada em terra habitada, km/h
HOME_GUST = (90, 110)  # rajada em Portugal, continente e ilhas, km/h
GALE_KT = 38  # abaixo disto não é uma tempestade: são ventos de montanha ou de vale
HOME = ((36.5, 42.2, -10, -6), (36.5, 40, -32, -24.5), (32, 33.5, -18, -16))  # continente, Açores, Madeira


def grid(ny, nx):
    d = 180 / (ny - 1)
    return np.meshgrid(90 - d * np.arange(ny), -180 + d * np.arange(nx), indexing="ij")


def inhabited(land, height):
    """Terra onde vive gente: sem Antártida, Gronelândia, extremo norte nem montanha (onde há sempre vento forte)."""
    LA, LO = grid(*land.shape)
    greenland = (LA > 59) & (LO > -75) & (LO < -10) & ~((LA < 67) & (LO > -25))
    return (land > 0.5) & (height < 500) & (LA > -57) & (LA < 72) & ~greenland


def level(w):
    """0 = não conta, 2 = significativa, 3 = muito grave (os mesmos níveis de js/lib/alerts.js)."""
    if w["kt"] < GALE_KT:
        return 0
    pairs = ((w["kt"], WIND_KT), (w.get("land", 0), LAND_GUST), (w.get("home", 0), HOME_GUST))
    return max(3 if v >= hi else 2 if v >= lo else 0 for v, (lo, hi) in pairs)


def km(lat1, lon1, lat2, lon2):
    a1, a2 = np.radians(lat1), np.radians(lat2)
    h = np.sin((a2 - a1) / 2) ** 2 + np.cos(a1) * np.cos(a2) * np.sin(np.radians(np.asarray(lon2) - lon1) / 2) ** 2
    return 12742 * np.arcsin(np.sqrt(np.clip(h, 0, 1)))


def smooth(p):
    """Média 3×3 (a grelha dá a volta ao mundo em longitude)."""
    q = (np.roll(p, 1, 1) + p + np.roll(p, -1, 1)) / 3
    q[1:-1] = (q[:-2] + q[1:-1] + q[2:]) / 3
    return q


def find_lows(p, u, v, height=None, gust=None, people=None):
    """Depressões de uma hora: [{lat, lon, p, depth, kt, …}], da mais cavada para a menos.
    p em hPa; u e v em m/s; `height` é a altitude do terreno (m), para ignorar mínimos falsos sobre as montanhas.
    Com a rajada `gust` (m/s) e a máscara `people` junta a maior rajada em terra habitada (land, lla, llo) e em Portugal (home), em km/h."""
    ny, nx = p.shape
    LA, LO = grid(ny, nx)
    lats, lons = LA[:, 0], LO[0]
    s = smooth(p)
    pad = np.pad(np.concatenate([s[:, -1:], s, s[:, :1]], axis=1), ((1, 1), (0, 0)), constant_values=np.inf)
    sides = np.array([np.roll(np.roll(pad, i, 0), j, 1)[1:-1, 1:-1] for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j])
    ok = (s <= sides.min(axis=0)) & (sides.max(axis=0) > s + 0.01)  # mais baixo do que os vizinhos, e não uma zona plana
    ok &= (np.abs(LA) >= LAT_MIN) & (np.abs(LA) <= LAT_MAX)
    if height is not None:
        ok &= height < 1000
    speed = np.hypot(u, v) * KT
    lows = []
    for i, j in sorted(zip(*np.nonzero(ok)), key=lambda c: s[c]):
        if any(km(lats[i], lons[j], w["lat"], w["lon"]) < SEP_KM for w in lows):
            continue
        dist = km(lats[i], lons[j], LA, LO)
        ring = np.abs(dist - SEP_KM) < 120
        depth = float(s[ring].mean() - s[i, j])
        if depth < DEPTH_MIN:
            continue
        lows.append({"lat": float(lats[i]), "lon": float(lons[j]), "p": float(p[i, j]), "depth": depth, "dist": dist})
    if lows:
        nearest = np.argmin([w["dist"] for w in lows], axis=0)  # cada ponto pertence à depressão mais próxima
        home = np.any([(LA >= a) & (LA <= b) & (LO >= c) & (LO <= e) for a, b, c, e in HOME], axis=0)
        for n, w in enumerate(lows):
            dist = w.pop("dist")
            own = (nearest == n) & (dist <= WIND_KM)
            far = (nearest == n) & (dist <= 2 * WIND_KM)  # as frentes chegam a Portugal com o centro ao largo da Irlanda
            w["kt"] = float(np.where(own, speed, 0).max())
            if gust is not None and people is not None:
                g = np.where(own & people, gust * KMH, 0)
                k = np.unravel_index(np.argmax(g), g.shape)
                w.update(land=float(g[k]), lla=float(lats[k[0]]), llo=float(lons[k[1]]), home=float(np.where(far & home, gust * KMH, 0).max()))
    return lows


def track(hours):
    """Liga as depressões de hora para hora. `hours` é [(tempo em horas, [depressões])], por ordem.
    Devolve trajetos: listas de depressões com a chave `t`."""
    tracks, active = [], []
    for t, lows in hours:
        pairs = []
        for n, tr in enumerate(active):
            a = tr[-1]
            dt = t - a["t"]
            if len(tr) > 1 and tr[-1]["t"] > tr[-2]["t"]:  # para onde iria se seguisse como até aqui
                f = 0.75 * dt / (a["t"] - tr[-2]["t"])
                glat, glon = a["lat"] + f * (a["lat"] - tr[-2]["lat"]), a["lon"] + f * ((a["lon"] - tr[-2]["lon"] + 180) % 360 - 180)
            else:
                glat, glon = a["lat"], a["lon"]
            for m, w in enumerate(lows):
                if km(a["lat"], a["lon"], w["lat"], w["lon"]) <= max(300, SPEED_MAX * dt):
                    pairs.append((float(km(glat, glon, w["lat"], w["lon"])), n, m))
        used_t, used_w, nxt = set(), set(), []
        for _, n, m in sorted(pairs):
            if n not in used_t and m not in used_w:
                used_t.add(n)
                used_w.add(m)
                active[n].append({**lows[m], "t": t})
                nxt.append(active[n])
        for m, w in enumerate(lows):
            if m not in used_w:
                tr = [{**w, "t": t}]
                tracks.append(tr)
                nxt.append(tr)
        active = nxt
    return tracks


MIN_HOURS = 12  # um centro que dura menos do que isto é ruído


def big_storms(tracks, t_run):
    """As grandes tempestades entre os trajetos, prontas a gravar. Os tempos vêm em horas desde 1970.

    O identificador não pode mudar de umas horas para as outras, senão a app voltava a avisar da mesma tempestade:
    vem do primeiro ponto do trajeto, que é quase sempre uma análise. Se o trajeto já existia no início da janela,
    esse ponto muda a cada atualização; aí usa-se o primeiro ponto em que foi uma grande tempestade.
    """
    t0 = min((tr[0]["t"] for tr in tracks), default=0)
    out = []
    for tr in tracks:
        levels = [level(w) for w in tr]
        if tr[-1]["t"] - tr[0]["t"] < MIN_HOURS or not any(levels):
            continue
        if tr[0]["t"] > t_run and not any(w.get("home", 0) >= HOME_GUST[0] for w in tr):
            continue  # ainda nem se formou: só interessa se vier para Portugal
        ref = tr[0] if tr[0]["t"] > t0 else tr[levels.index(next(x for x in levels if x))]
        out.append({
            "id": f"{int(ref['t'])}-{round(ref['lat'])}-{round(ref['lon'])}".replace("--", "-m"),
            "pts": [{"t": int(w["t"] * 3600), "lat": w["lat"], "lon": w["lon"], "p": round(w["p"]), "kt": round(w["kt"], 1),
                     "land": round(w.get("land", 0)), "lla": w.get("lla"), "llo": w.get("llo"), "home": round(w.get("home", 0)), "lv": lv}
                    for w, lv in zip(tr, levels)],
        })
    return out
