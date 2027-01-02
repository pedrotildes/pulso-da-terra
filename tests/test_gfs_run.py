"""Testes da escolha da corrida do GFS (sem a NOAA).  python3 -m unittest discover -s tests -p 'test_gfs_run.py'"""
import datetime as dt
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))
import gfs_run as g  # noqa: E402


def site(run, valid, n=13):
    return {"run": run, "frames": [{"valid": valid}] * n}


class Corrida(unittest.TestCase):
    now = dt.datetime(2027, 1, 2, 12, 20)

    def test_escolhe_a_corrida_completa_mais_recente(self):
        h = lambda hour, day=2: dt.datetime(2027, 1, day, hour)
        self.assertEqual(g.pick(self.now, lambda run, fh: run <= h(6)), (h(6), 6))
        # a das 06h ainda a meio: fica a das 00h, com a hora «agora» certa
        self.assertEqual(g.pick(self.now, lambda run, fh: run <= h(0)), (h(0), 12))
        self.assertIsNone(g.pick(self.now, lambda run, fh: False))
        # passagem da meia-noite e hora mínima de previsão
        self.assertEqual(g.pick(dt.datetime(2027, 1, 2, 0, 10), lambda run, fh: run <= h(18, 1)), (h(18, 1), 6))
        self.assertEqual(next(g.candidates(self.now)), (h(12), 3))

    def test_so_publica_se_houver_novidade(self):
        choice = (dt.datetime(2027, 1, 2, 6), 6)
        self.assertFalse(g.is_news(choice, site("2027-01-02T06:00Z", "2027-01-02T12:00Z")))
        self.assertTrue(g.is_news(choice, site("2027-01-02T00:00Z", "2027-01-02T12:00Z")))  # corrida nova
        self.assertTrue(g.is_news(choice, site("2027-01-02T06:00Z", "2027-01-02T09:00Z")))  # «agora» avançou 3 h
        self.assertTrue(g.is_news(choice, site("2027-01-02T06:00Z", "2027-01-02T12:00Z", 5)))  # ficou a meio
        self.assertTrue(g.is_news(choice, None))
        self.assertFalse(g.is_news(None, None))
        self.assertFalse(g.is_news(choice, site("2027-01-02T12:00Z", "2027-01-02T15:00Z")))  # o site já vai à frente


if __name__ == "__main__":
    unittest.main()
