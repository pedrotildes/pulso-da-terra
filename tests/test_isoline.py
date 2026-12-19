"""Testes do tools/isoline.py: python3 -m unittest discover -s tests -p 'test_*.py'

As fichas são feitas pela própria app (js/lib/isoline.js, através do Node), para testar o caminho todo:
figura exportada → proposta → validação do publicador → caixa.
"""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "tools"))
import isoline  # noqa: E402

PUBLICADOR_PY = isoline.PUBLICADOR / ".venv" / "bin" / "python"
TEM_PUBLICADOR = PUBLICADOR_PY.exists()
TEM_NODE = shutil.which("node") is not None

# Faz na app (Node) a ficha e a PNG com a ficha lá dentro, como no botão «Figura para a isoline».
NODE = r"""
import { buildFicha, pngWithText, areaLabel } from './js/lib/isoline.js';
import { writeFileSync } from 'node:fs';
const [out, kind, lote] = process.argv.slice(-3);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const now = Date.parse('2026-12-19T12:00:00Z');
const comum = { on: ['sismo'], plates: true, ctx: {}, mode: {}, rangeLabel: 'últimos 30 dias', counts: { sismo: 41 }, now, link: 'https://pedrotildes.github.io/pulso-da-terra/#x' };
let fichas;
if (kind === 'sismo') {
  const ev = { id: 'us7000abcd', cat: 'sismo', title: '12 km a SO de Angra do Heroísmo, Açores', lat: 38.6, lon: -27.3, depth: 10.2, mag: 4.6, time: now - 3600e3 };
  fichas = [buildFicha({ ...comum, title: ev.title, sub: 'Sismos · 19 dez', defaults: { title: ev.title, sub: 'Sismos · 19 dez' }, kind: 'evento', ev,
    catName: 'Sismos', catIcon: '🫨', center: { lat: 38.6, lng: -27.3 }, zoom: 6, area: areaLabel({ center: { lat: 38.6, lng: -27.3 }, zoom: 6 }),
    explanation: { paragraphs: ['Os Açores ficam junto à [[junção tripla]] de três placas, que se afastam 2 cm por ano.'] } })];
} else if (kind === 'lote') {
  const { STORIES } = await import('./js/stories.js');
  const story = STORIES.find((s) => s.id === 'acores');
  fichas = story.steps.slice(0, 3).map((step, i) => buildFicha({ ...comum, title: step.title, sub: 'Sismos de magnitude 2,5 ou mais · últimos 30 dias',
    defaults: { title: step.title, sub: 'Sismos de magnitude 2,5 ou mais · últimos 30 dias' }, kind: 'historia', story, step, stepIndex: i, stepCount: 6,
    center: { lat: 38.6, lng: -28 }, zoom: 5.2, area: areaLabel({ center: { lat: 38.6, lng: -28 }, zoom: 5.2 }),
    lote, exportCount: 3 }));
} else {
  const story = { id: 'acores', title: 'Porque tremem os Açores?', icon: '🏝️', summary: 'Três placas, uma dorsal e um rifte.', local: 'Açores' };
  const steps = [{ title: 'Três placas num só arquipélago', text: 'Os Açores ficam junto à [[junção tripla]].' },
                 { title: 'O Rifte da Terceira', text: 'O rifte abre-se alguns milímetros por ano. Clica num sismo.' }];
  fichas = steps.map((step, i) => buildFicha({ ...comum, title: step.title, sub: '', defaults: { title: step.title, sub: '' }, kind: 'historia', story, step,
    stepIndex: i, stepCount: 6, center: { lat: 38.6, lng: -27.3 }, zoom: 5.5, area: areaLabel({ center: { lat: 38.6, lng: -27.3 }, zoom: 5.5 }) }));
}
fichas.forEach((f, i) => {
  const ficha = { ...f, formato: '1:1', criada: new Date(now + i * 60e3).toISOString() };
  writeFileSync(`${out}/isoline-${f.serie}-${lote ?? ''}2026121912${String(i).padStart(2, '0')}.png`, pngWithText(png, 'isoline', JSON.stringify(ficha)));
});
"""


def figuras(pasta: Path, kind: str, lote: str = "") -> None:
    subprocess.run(["node", "--input-type=module", "-e", NODE, str(pasta), kind, lote], cwd=RAIZ, check=True)


class Numeros(unittest.TestCase):
    def test_numeros_em_portugues(self):
        self.assertEqual(isoline.sem_emoji("🏝️ Porque tremem os Açores?"), "Porque tremem os Açores?")
        self.assertEqual(isoline.numeros("8,9 m e 15,3 s; 1 755 sismos; M≥5 em 2011; #M6"), ["8.9", "15.3", "1755", "5", "2011"])

    def test_numero_que_nao_vem_dos_dados(self):
        p = {"categoria": "analise", "fontes": "USGS", "texto": "Sismo de 6,2 e 7 réplicas.\n\nAnálise da isoline.earth. Fontes: USGS.\n\n#sismos2026",
             "capa": {"titulo": "Sismo", "alt": "x"}, "slides": []}
        erros = isoline.conferir_numeros(p, {"6.2"})
        self.assertEqual(erros, ["texto: o número 7 não vem dos dados da figura"])


class Fechos(unittest.TestCase):
    @unittest.skipUnless(TEM_PUBLICADOR, "sem o publicador")
    def test_fechos_iguais_aos_do_publicador(self):
        codigo = ("import json; from publicador.proposta import fecho, linha_fontes; "
                  "print(json.dumps([fecho(c, 'USGS; NASA Blue Marble.') for c in ('previsao', 'tempo', 'analise')] + [linha_fontes('tempo', 'USGS')]))")
        r = subprocess.run([str(PUBLICADOR_PY), "-c", codigo], cwd=isoline.PUBLICADOR, capture_output=True, text=True, check=True)
        deles = json.loads(r.stdout)
        nossos = [isoline.fecho(c, "USGS; NASA Blue Marble.") for c in ("previsao", "tempo", "analise")] + [isoline.linha_fontes("tempo", "USGS")]
        self.assertEqual(nossos, deles)


@unittest.skipUnless(TEM_NODE, "sem o Node")
class Caminho(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.downloads, self.propostas, self.caixa = (self.tmp / n for n in ("downloads", "propostas", "caixa"))
        self.downloads.mkdir()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_a_ficha_feita_na_app_le_se_em_python(self):
        figuras(self.downloads, "sismo")
        (png,) = self.downloads.glob("isoline-*.png")
        f = isoline.ler_ficha(png)
        self.assertEqual(f["serie"], "sismo-us7000abcd")
        self.assertEqual(f["categoria"], "tempo")
        self.assertEqual(f["local"], "Açores")

    def test_sismo_nos_acores_publicacao_de_tempo(self):
        figuras(self.downloads, "sismo")
        (pasta,) = isoline.preparar(self.downloads, self.propostas)
        self.assertEqual(list(self.downloads.glob("*.png")), [])  # as figuras saem das transferências
        p = json.loads((pasta / "proposta.json").read_text(encoding="utf-8"))
        self.assertEqual(p["categoria"], "tempo")
        self.assertEqual(p["local"], "Açores")
        self.assertEqual(p["fontes"], "USGS; Bird (2003); NASA Blue Marble; © OpenStreetMap")
        self.assertEqual(p["capa"]["numero"], "4,6")
        self.assertTrue(p["texto"].startswith("🫨 Sismo de magnitude 4,6 — 12 km a SO de Angra do Heroísmo, Açores"))
        self.assertIn("\n\nDados: USGS; Bird (2003); NASA Blue Marble; © OpenStreetMap.\n\n" + isoline.FECHO_TEMPO, p["texto"])
        # a linha do Pulso vem antes da linha dos dados e do fecho, como no documento da isoline
        self.assertIn("\n\nExplora estes dados no Pulso da Terra: pedrotildes.github.io/pulso-da-terra\n\nDados: ", p["texto"])
        self.assertEqual(isoline.conferir_regras(p, pasta), [])
        fichas = json.loads((pasta / "fichas.json").read_text(encoding="utf-8"))
        self.assertEqual(isoline.conferir_numeros(p, isoline.permitidos(fichas)), [])
        if TEM_PUBLICADOR:
            self.assertIsNone(isoline.validar_no_publicador(pasta))

    def test_historia_exportada_de_uma_vez_substitui_a_anterior(self):
        figuras(self.downloads, "lote", "acores.1")
        isoline.preparar(self.downloads, self.propostas)
        figuras(self.downloads, "lote", "acores.2")
        (pasta,) = isoline.preparar(self.downloads, self.propostas)
        fichas = json.loads((pasta / "fichas.json").read_text(encoding="utf-8"))
        self.assertEqual({f["lote"] for f in fichas}, {"acores.2"})
        self.assertEqual(len(list((pasta / "figuras").glob("*.png"))), 3)
        p = json.loads((pasta / "proposta.json").read_text(encoding="utf-8"))
        self.assertEqual(p["capa"]["linhas"], ["Três placas, um arquipélago", "O Rifte da Terceira", "Até Lisboa, 1755"])
        self.assertEqual(p["capa"]["onde_quando"], "Açores · 19 de dezembro de 2026")
        self.assertEqual([s["subtitulo"] for s in p["slides"]], ["Sismos de magnitude 2,5 ou mais · últimos 30 dias"] * 3)
        self.assertEqual(isoline.conferir_regras(p, pasta), [])
        self.assertEqual(isoline.conferir_numeros(p, isoline.permitidos(fichas)), [])
        if TEM_PUBLICADOR:
            self.assertIsNone(isoline.validar_no_publicador(pasta))

    def test_historia_vira_carrossel_e_entrega_na_caixa(self):
        figuras(self.downloads, "historia")
        (pasta,) = isoline.preparar(self.downloads, self.propostas)
        p = json.loads((pasta / "proposta.json").read_text(encoding="utf-8"))
        self.assertEqual(p["serie"], "historia-acores")
        self.assertEqual(p["categoria"], "analise")
        # «Três placas num só arquipélago» tem mais de 28 letras: em vez das linhas, a capa leva o resumo
        self.assertNotIn("linhas", p["capa"])
        self.assertEqual(p["capa"]["numero_legenda"], "Três placas, uma dorsal e um rifte.")
        self.assertEqual([s["titulo"] for s in p["slides"]], ["Três placas num só arquipélago", "O Rifte da Terceira"])
        self.assertNotIn("Clica", p["texto"])
        self.assertTrue(p["texto"].rstrip().endswith("#geografia"))
        # um número acrescentado à mão é recusado
        p["texto"] = p["texto"].replace("Três placas, uma dorsal", "Três placas, 47 sismos, uma dorsal")
        (pasta / "proposta.json").write_text(json.dumps(p, ensure_ascii=False), encoding="utf-8")
        with self.assertRaises(SystemExit) as e:
            isoline.entregar(pasta, self.propostas, caixa_dir=self.caixa)
        self.assertIn("o número 47 não vem dos dados", str(e.exception))
        # sem esse número, entrega
        p["texto"] = p["texto"].replace("47 sismos, ", "")
        (pasta / "proposta.json").write_text(json.dumps(p, ensure_ascii=False), encoding="utf-8")
        final = isoline.entregar(pasta, self.propostas, caixa_dir=self.caixa)
        self.assertTrue((final / "proposta.json").exists())
        self.assertEqual(sorted(f.name for f in final.glob("*.png")), ["01_historia-acores.png", "02_historia-acores.png"])
        self.assertTrue(final.name.startswith("pulso-da-terra.historia-acores."))
        self.assertFalse(pasta.exists())  # arquivada em propostas/entregues/


if __name__ == "__main__":
    unittest.main()
