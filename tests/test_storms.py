"""Testes do detetor de tempestades extratropicais, com depressões inventadas (sem a NOAA).
   .venv/bin/python -m unittest discover -s tests -p 'test_storms.py'"""
import os
import sys
import unittest

try:
    import numpy as np
except ImportError:  # o Python do sistema não tem numpy
    np = None
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))
if np is not None:
    import storms


def world(*lows):
    """Pressão, vento e rajada com depressões redondas: (lat, lon, hPa abaixo de 1015, vento máximo em m/s)."""
    LA, LO = storms.grid(181, 360)
    p, speed = np.full(LA.shape, 1015.0), np.full(LA.shape, 3.0)
    for lat, lon, drop, wind in lows:
        r = storms.km(lat, lon, LA, LO)
        p -= drop * np.exp(-(r / 600) ** 2)
        speed = np.maximum(speed, wind * (r / 300) * np.exp(1 - r / 300))
    return p, speed, np.zeros_like(p), speed * 1.3


@unittest.skipIf(np is None, "precisa de numpy")
class Tempestades(unittest.TestCase):
    def lows(self, *args, people=None):
        p, u, v, g = world(*args)
        return storms.find_lows(p, u, v, np.zeros_like(p), g, people if people is not None else np.zeros(p.shape, bool))

    def test_encontra_o_centro_mesmo_junto_ao_antimeridiano(self):
        for lon in (-30, 179, -180):
            found = self.lows((50, lon, 50, 35))
            self.assertEqual([(w["lat"], w["lon"]) for w in found], [(50, lon)])
            self.assertAlmostEqual(found[0]["kt"], 35 * storms.KT, delta=2)

    def test_ignora_tropicos_e_depressoes_fracas(self):
        self.assertEqual(self.lows((15, -60, 50, 40)), [])
        self.assertEqual(self.lows((50, -30, 5, 30)), [])

    def test_cada_depressao_fica_com_o_seu_vento(self):
        a, b = sorted(self.lows((50, -40, 50, 36), (50, 0, 40, 20)), key=lambda w: w["lon"])
        self.assertGreater(a["kt"], 64)
        self.assertLess(b["kt"], 45)

    def test_rajadas_em_portugal_contam_a_partir_de_90(self):
        w = self.lows((44, -12, 40, 27))[0]
        self.assertGreater(w["home"], 90)
        self.assertEqual(storms.level({"kt": 50, "land": 0, "home": 91}), 2)
        self.assertEqual(storms.level({"kt": 50, "land": 109, "home": 89}), 0)
        self.assertEqual(storms.level({"kt": 50, "land": 131, "home": 0}), 3)
        self.assertEqual(storms.level({"kt": 30, "land": 131, "home": 0}), 0, "vento de montanha")
        self.assertEqual([storms.level({"kt": k}) for k in (63, 64, 81)], [0, 2, 3])

    def move(self, n=9, t0=100, lon0=-50, **kw):
        return [(t0 + 6 * k, self.lows((45 + k, lon0 + 5 * k, 50, 20 + 3 * k), **kw)) for k in range(n)]

    def test_segue_a_tempestade_e_o_identificador_nao_muda(self):
        calm = [(70 + 6 * k, []) for k in range(5)]
        hours = calm + [(70 + 29, [])] + self.move()
        a = storms.big_storms(storms.track(hours[:-2]), 200)
        b = storms.big_storms(storms.track(hours), 200)
        self.assertEqual((len(a), len(b)), (1, 1))
        self.assertEqual(a[0]["id"], b[0]["id"])
        self.assertEqual(len(b[0]["pts"]), 9)
        self.assertEqual(b[0]["pts"][0]["lv"], 0)
        self.assertGreaterEqual(b[0]["pts"][-1]["lv"], 2)

    def test_identificador_igual_quando_o_inicio_sai_da_janela(self):
        hours = self.move(12)
        ids = {storms.big_storms(storms.track(hours[k:]), 200)[0]["id"] for k in (0, 1, 2)}
        self.assertEqual(len(ids), 1)

    def test_duas_tempestades_que_se_cruzam_nao_se_trocam(self):
        hours = [(6 * k, self.lows((50, -60 + 6 * k, 50, 36), (35, 0 - 2 * k, 40, 36))) for k in range(8)]
        big = storms.big_storms(storms.track(hours), 100)
        self.assertEqual(sorted({p["lat"] for p in s["pts"]} == {50.0} for s in big), [False, True])

    def test_as_que_ainda_nao_se_formaram_so_contam_se_vierem_para_portugal(self):
        longe = storms.track(self.move(6, lon0=150))
        self.assertEqual(storms.big_storms(longe, 90), [])
        perto = storms.track([(100 + 6 * k, self.lows((42, -40 + 5 * k, 50, 34))) for k in range(6)])
        self.assertEqual(len(storms.big_storms(perto, 90)), 1)


if __name__ == "__main__":
    unittest.main()
