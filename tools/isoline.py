#!/usr/bin/env python3
"""Propostas para a isoline.earth a partir das figuras exportadas no modo isoline da Captura.

A app corre no browser e não escreve na caixa do publicador. As figuras que ela descarrega
(isoline-<série>-<data>.png) levam dentro uma «ficha» com o título, o texto de rascunho, as fontes,
a categoria e os números dos dados. Este script junta-as em propostas e entrega-as ao publicador,
que as mostra ao Pedro no Telegram. Nada é publicado sem o toque dele.

    python3 tools/isoline.py              mostra as figuras novas e as propostas por entregar
    python3 tools/isoline.py preparar     junta as figuras novas em propostas (uma por série) e faz a pré-visualização
    python3 tools/isoline.py entregar SÉRIE   confere outra vez e entrega na caixa do publicador

As propostas ficam em propostas/<série>/ (fora do git): proposta.json pode ser editado à mão antes de
entregar. Antes de entregar, o script confere as regras da isoline, que cada número do texto vem dos
dados da ficha e a validação do próprio publicador. Contrato: ~/Projetos/Isoline/docs/pulso-da-terra.md.
Só biblioteca-padrão (Python 3.9+); a validação e a pré-visualização usam o Python do publicador.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import isoline_caixa as caixa  # noqa: E402  (cópia do caixa.py do publicador)

RAIZ = Path(__file__).resolve().parent.parent
ORIGEM = "pulso-da-terra"
SITE = "pedrotildes.github.io/pulso-da-terra"
PUBLICADOR = Path(os.environ.get("ISOLINE_PUBLICADOR", Path.home() / "Projetos" / "Isoline" / "publicador"))

# Fechos fixos do publicador (publicador/publicador/proposta.py), tal e qual. O teste compara-os com o original.
FECHO_PREVISAO = ("Esta é uma previsão da isoline.earth e não substitui os avisos oficiais. "
                  "Acompanhe os avisos do IPMA em ipma.pt.")
FECHO_TEMPO = ("Esta é uma análise da isoline.earth e não substitui a informação oficial. "
               "Acompanhe o IPMA em ipma.pt.")
LOCAIS = ("Porto", "Açores", "São Miguel", "Ponta Delgada", "Nordeste (São Miguel)", "Madeira", "Funchal")
MAX_TEXTO, MAX_HASHTAGS, MAX_ALT, MAX_SLIDES, MAX_FONTES = 2200, 30, 300, 9, 200
_AVISO = re.compile(r"\b(avisos?|alertas?)\b", re.IGNORECASE)


def fontes_limpas(fontes: str) -> str:
    f = fontes.strip()
    return f[:-1].rstrip() if f.endswith(".") else f


def linha_fontes(categoria: str, fontes: str) -> str | None:
    return f"Dados: {fontes_limpas(fontes)}." if categoria == "tempo" else None


def fecho(categoria: str, fontes: str | None) -> str:
    if categoria == "previsao":
        return FECHO_PREVISAO
    if categoria == "tempo":
        return FECHO_TEMPO
    return f"Análise da isoline.earth. Fontes: {fontes_limpas(fontes or '')}."


# ── PNG: a ficha está num bloco iTXt chamado «isoline» ──

def ler_ficha(caminho: Path) -> dict | None:
    try:
        dados = Path(caminho).read_bytes()
    except OSError:
        return None
    if dados[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    off = 8
    while off + 8 <= len(dados):
        (tam,) = struct.unpack(">I", dados[off:off + 4])
        tipo = dados[off + 4:off + 8]
        corpo = dados[off + 8:off + 8 + tam]
        if tipo == b"iTXt":
            z = corpo.find(b"\0")
            if corpo[:z] == b"isoline" and corpo[z + 1] == 0:  # sem compressão
                p = corpo.index(b"\0", z + 3) + 1  # língua
                p = corpo.index(b"\0", p) + 1  # palavra traduzida
                try:
                    return json.loads(corpo[p:].decode("utf-8"))
                except ValueError:
                    return None
        if tipo == b"IEND":
            break
        off += 12 + tam
    return None


# ── Fontes (igual ao fontesLinha da app) ──

def fontes_linha(lista: list[str], sep: str = "; ") -> str:
    nasa = [s[5:] for s in lista if s.startswith("NASA ")]
    noaa = sorted((s[5:] for s in lista if s.startswith("NOAA ")), key=len)
    cop = [s[11:] for s in lista if s.startswith("Copernicus ")]
    out: list[str] = []
    for s in lista:
        for pref, nome in (("NASA ", "NASA"), ("NOAA ", "NOAA"), ("Copernicus ", "Copernicus")):
            if s.startswith(pref):
                if nome not in out:
                    out.append(nome)
                break
        else:
            out.append(s)

    def nome(s: str) -> str:
        if s == "NASA":
            return f"NASA {nasa[0]}" if len(nasa) == 1 else f"NASA ({', '.join(nasa)})"
        if s == "NOAA":
            return "NOAA " + " e ".join(noaa)
        if s == "Copernicus":
            return f"Copernicus {cop[0]}" if len(cop) == 1 else f"Copernicus ({', '.join(cop)})"
        return s

    return sep.join(nome(s) for s in out)


# ── Números: cada número do texto tem de vir dos dados da ficha ──

_NUM = re.compile(r"(?<![\w#])\d{1,3}(?:[  \u202f]\d{3})+(?:,\d+)?(?!\d)|(?<![\w#])\d+(?:[.,]\d+)?")


def numeros(texto: str) -> list[str]:
    """Os números de um texto, normalizados («1 755» → 1755, «8,9» → 8.9)."""
    out = []
    for m in _NUM.finditer(texto or ""):
        s = re.sub(r"[  \u202f]", "", m.group()).replace(",", ".")
        try:
            out.append(_norm(float(s)))
        except ValueError:
            pass
    return out


def _norm(x: float) -> str:
    return f"{x:.6g}"


def permitidos(fichas: list[dict]) -> set[str]:
    """Os números que a app tirou dos dados (e das explicações e histórias, que foram escritas com dados)."""
    ok: set[str] = set()

    def juntar(v):
        if isinstance(v, bool) or v is None:
            return
        if isinstance(v, (int, float)):
            ok.add(_norm(float(v)))
        elif isinstance(v, str):
            ok.update(numeros(v))
        elif isinstance(v, dict):
            for w in v.values():
                juntar(w)
        elif isinstance(v, list):
            for w in v:
                juntar(w)

    for f in fichas:
        juntar(f.get("dados"))
        juntar([f.get("texto"), f.get("capa"), f.get("alt"), f.get("sugestao"), f.get("historia"), f.get("creditos")])
        juntar(f.get("passos"))
    ok.add(_norm(float(len(fichas))))  # «História guiada · 3 mapas»
    return ok


def textos_a_conferir(p: dict) -> list[tuple[str, str]]:
    """Os textos da proposta com números a conferir (sem os fechos, a linha das fontes e as hashtags)."""
    texto = p.get("texto", "")
    for fixo in (fecho(p["categoria"], p.get("fontes")), linha_fontes(p["categoria"], p.get("fontes", "")) or ""):
        if fixo:
            texto = texto.replace(fixo, "")
    texto = re.sub(r"#\w+", "", texto)
    out = [("texto", texto)]
    capa = p.get("capa", {})
    for c in ("titulo", "onde_quando", "numero", "numero_legenda", "nota", "alt"):
        if capa.get(c):
            out.append((f"capa.{c}", capa[c]))
    for ln in capa.get("linhas") or []:
        out.append(("capa.linhas", ln))
    for i, s in enumerate(p.get("slides", []), 1):
        for c in ("titulo", "subtitulo", "alt"):
            if s.get(c):
                out.append((f"slide {i} {c}", s[c]))
    return out


def conferir_numeros(p: dict, ok: set[str]) -> list[str]:
    erros = []
    for onde, t in textos_a_conferir(p):
        for n in numeros(t):
            if n not in ok:
                erros.append(f"{onde}: o número {n.replace('.', ',')} não vem dos dados da figura")
    return erros


# ── Regras da isoline (as do publicador e as do Pulso) ──

def conferir_regras(p: dict, pasta: Path | None = None) -> list[str]:
    erros = []
    if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9._-]*", p.get("id", "")):
        erros.append(f"id inválido: {p.get('id')!r} (só letras ASCII, algarismos, «.», «_» e «-»)")
    if p.get("categoria") not in ("previsao", "tempo", "analise"):
        erros.append(f"categoria desconhecida: {p.get('categoria')}")
    fontes = p.get("fontes") or ""
    if "pulso" in fontes.lower():
        erros.append("as fontes não podem ter o nome da app")
    if "\n" in fontes.strip() or len(fontes_limpas(fontes)) > MAX_FONTES:
        erros.append(f"fontes: uma só linha, até {MAX_FONTES} caracteres")
    if p.get("local") is not None and p["local"] not in LOCAIS:
        erros.append(f"local fora da lista do publicador: {p['local']}")
    texto = p.get("texto", "")
    if len(texto) > MAX_TEXTO:
        erros.append(f"texto com {len(texto)} caracteres (máximo {MAX_TEXTO})")
    if len(re.findall(r"(?<!\w)#\w+", texto)) > MAX_HASHTAGS:
        erros.append(f"mais de {MAX_HASHTAGS} hashtags")
    f = fecho(p.get("categoria", ""), fontes)
    if f not in texto:
        erros.append("falta o fecho da categoria no texto")
    else:
        depois = texto.rsplit(f, 1)[1]
        if re.sub(r"#\w+", "", depois).strip():
            erros.append("depois do fecho só podem vir hashtags")
    resto = texto.replace(f, "").replace(linha_fontes(p.get("categoria", ""), fontes) or "\0", "")
    for frase in re.split(r"(?<=[.!?])\s+|\n+", resto):
        if _AVISO.search(frase) and "IPMA" not in frase:
            erros.append(f"frase com «aviso» ou «alerta» sem «IPMA»: {frase.strip()}")
    if len(p.get("slides", [])) > MAX_SLIDES:
        erros.append(f"mais de {MAX_SLIDES} diapositivos (o máximo são 10 imagens com a capa)")
    alts = [("capa", p.get("capa", {}).get("alt"))] + [(f"slide {i}", s.get("alt")) for i, s in enumerate(p.get("slides", []), 1)]
    for onde, alt in alts:
        if not alt or len(alt) > MAX_ALT:
            erros.append(f"alt em falta ou com mais de {MAX_ALT} caracteres em {onde}")
    capa = p.get("capa", {})
    if capa.get("numero") and capa.get("linhas"):
        erros.append("a capa tem número ou linhas, nunca os dois")
    if pasta is not None:
        for i, s in enumerate(p.get("slides", []), 1):
            nome = s.get("figura") or s.get("imagem_pronta")
            if not nome or not (pasta / nome).is_file():
                erros.append(f"slide {i}: falta a imagem {nome}")
    return erros


# ── Montar uma proposta a partir das fichas de uma série ──

def _agora() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _iso(t: datetime) -> str:
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def carimbar(p: dict, horas: int, agora: datetime | None = None) -> dict:
    """Data de criação, validade e id (refeitos no momento de entregar)."""
    agora = agora or _agora()
    p["criada"] = _iso(agora)
    p["valida_ate"] = _iso(agora + timedelta(hours=horas))
    p["id"] = f"{ORIGEM}.{p['serie']}.{agora.strftime('%Y%m%d%H%M')}"
    return p


def _categoria(fichas: list[dict]) -> str:
    cats = {f.get("categoria") for f in fichas}
    if "tempo" in cats:
        return "tempo"
    if cats == {"previsao"}:
        return "previsao"
    return "analise"


_EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\u3030\u303D\uFE0F\u200D]+")


def sem_emoji(t: str) -> str:
    """Os diapositivos usam a letra do publicador, que não tem emojis (sairiam quadrados)."""
    return re.sub(r"\s{2,}", " ", _EMOJI.sub("", t or "")).strip(" ·—-")


def nome_figura(i: int, f: dict) -> str:
    return f"{i:02d}_{f['serie'][:40]}.png"


def montar(fichas: list[dict], ligacao: bool = True, agora: datetime | None = None) -> dict:
    """A proposta (sem imagens) a partir das fichas ordenadas de uma série."""
    primeira = fichas[0]
    serie = primeira["serie"]
    categoria = _categoria(fichas)
    lista: list[str] = []
    for f in fichas:
        for s in f.get("fontes_lista") or []:
            if s not in lista:
                lista.append(s)
    fontes = fontes_linha(lista) if lista else primeira.get("fontes", "")
    locais = {f.get("local") for f in fichas}
    local = locais.pop() if len(locais) == 1 else None

    slides = [{
        "titulo": sem_emoji(f.get("titulo") or (f.get("sugestao") or {}).get("title") or ""),
        **({"subtitulo": sem_emoji(f["subtitulo"])} if sem_emoji(f.get("subtitulo") or "") else {}),
        "figura": nome_figura(i, f),
        "alt": f.get("alt", ""),
    } for i, f in enumerate(fichas, 1)]

    hist = primeira.get("historia")
    if hist:
        # A capa vem da história (stories.js: onde e linhas)
        titulos = [s["titulo"] for s in slides]
        capa = dict(primeira.get("capa") or {"titulo": hist["titulo"]})
        if not capa.get("linhas"):
            capa["linhas"] = titulos if len(titulos) <= 4 and all(len(t) <= 28 for t in titulos) else None
        if not capa.get("linhas") and hist.get("resumo"):
            capa["numero_legenda"] = hist["resumo"]
        linhas = capa.get("linhas") or []
        capa["alt"] = (f"Capa: {hist['titulo']}" + (f" ({'; '.join(linhas)})" if linhas else "") + ".")[:MAX_ALT]
        corpo = [f"{hist.get('icone', '')} {hist['titulo']}".strip(), hist.get("resumo", "")]
        corpo += [f"▸ {s['titulo']}\n{f['texto']}" if f.get("texto") else f"▸ {s['titulo']}" for s, f in zip(slides, fichas)]
    else:
        capa = dict(primeira["capa"])
        corpo = []
        for f in fichas:
            for par in (f.get("texto") or "").split("\n\n"):
                if par.strip() and par.strip() not in corpo:
                    corpo.append(par.strip())
    capa = {k: (sem_emoji(v) if isinstance(v, str) and k != "alt" else v) for k, v in capa.items() if v not in (None, "")}

    tags: list[str] = []
    for f in fichas:
        for t in f.get("hashtags") or []:
            if t not in tags:
                tags.append(t)
    tags = tags[:10]

    def compor(partes: list[str]) -> str:
        blocos = [p for p in partes if p]
        if ligacao:
            blocos.append(f"Explora estes dados no Pulso da Terra: {SITE}")  # a linha do documento da isoline
        linha = linha_fontes(categoria, fontes)
        if linha:
            blocos.append(linha)
        blocos.append(fecho(categoria, fontes))
        if tags:
            blocos.append(" ".join(tags))
        return "\n\n".join(blocos)

    texto = compor(corpo)
    while len(texto) > MAX_TEXTO and len(corpo) > 1:
        corpo = corpo[:-1]  # tira parágrafos do fim até caber
        texto = compor(corpo)

    p = {
        "versao": 1, "acao": "propor", "origem": ORIGEM, "serie": serie, "categoria": categoria,
        "fontes": fontes, "capa": capa, "slides": slides, "texto": texto,
        "registo": {"serie": serie, "figuras": len(fichas), "ligacao": primeira.get("ligacao"),
                    **{k: v for f in fichas for k, v in (f.get("dados") or {}).items()}},
    }
    if local:
        p["local"] = local
    return carimbar(p, min(f.get("validade_horas", 24) for f in fichas), agora)


# ── Pastas ──

def downloads_padrao() -> Path:
    return Path.home() / "Downloads"


def figuras_novas(pasta: Path) -> tuple[list[tuple[Path, dict]], list[Path]]:
    """(figuras para propostas, figuras 9:16 para as stories à mão)."""
    boas, stories = [], []
    for png in sorted(Path(pasta).glob("isoline-*.png")):
        ficha = ler_ficha(png)
        if not ficha or ficha.get("origem") != ORIGEM:
            continue
        if ficha.get("formato") == "9:16":
            stories.append(png)
        else:
            boas.append((png, ficha))
    return boas, stories


def ordenar(fichas: list[dict]) -> list[dict]:
    return sorted(fichas, key=lambda f: (f.get("passo", 1), f.get("criada", "")))


def _python_publicador() -> Path | None:
    py = PUBLICADOR / ".venv" / "bin" / "python"
    return py if py.exists() else None


def validar_no_publicador(pasta: Path) -> str | None:
    """None se o publicador aceita a proposta; senão, o motivo (ou um aviso se não deu para validar)."""
    py = _python_publicador()
    if not py:
        return f"não encontrei o publicador em {PUBLICADOR} para validar"
    r = subprocess.run([str(py), "-c", "import sys; from publicador.proposta import validar; print(validar(sys.argv[1])[1])", str(pasta)],
                       cwd=PUBLICADOR, capture_output=True, text=True)
    if r.returncode != 0:
        return f"a validação do publicador falhou: {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else r.returncode}"
    saida = r.stdout.strip()
    return None if saida == "None" else saida


def previsualizar(pasta: Path) -> list[Path]:
    """Os diapositivos tal como o publicador os vai fazer (previa/01.jpg = capa…)."""
    py = _python_publicador()
    if not py:
        return []
    saida = pasta / "previa"
    shutil.rmtree(saida, ignore_errors=True)
    saida.mkdir()
    codigo = ("import json, sys; from pathlib import Path; from publicador.slides import fazer_imagens; "
              "p = json.loads(Path(sys.argv[1], 'proposta.json').read_text(encoding='utf-8')); "
              "fazer_imagens(p, sys.argv[1], sys.argv[2])")
    r = subprocess.run([str(py), "-c", codigo, str(pasta), str(saida)], cwd=PUBLICADOR, capture_output=True, text=True)
    if r.returncode != 0:
        print(f"  ⚠️  não consegui fazer a pré-visualização: {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else r.returncode}")
        return []
    return sorted(saida.glob("*.jpg"))


def ler_json(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


def escrever_json(p: Path, dados) -> None:
    p.write_text(json.dumps(dados, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def preparar(downloads: Path, propostas: Path, ligacao: bool = True, mover: bool = True) -> list[Path]:
    boas, stories = figuras_novas(downloads)
    for s in stories:
        print(f"📱 {s.name}: formato 9:16, para pores à mão nas stories (o publicador ainda não as publica).")
    if not boas:
        print("Não há figuras novas para a isoline em", downloads)
        return []
    series: dict[str, list[tuple[Path, dict]]] = {}
    for png, ficha in boas:
        series.setdefault(ficha["serie"], []).append((png, ficha))
    feitas = []
    for serie, itens in series.items():
        pasta = propostas / serie
        pasta.mkdir(parents=True, exist_ok=True)
        figs = pasta / "figuras"
        figs.mkdir(exist_ok=True)
        anteriores = ler_json(pasta / "fichas.json") if (pasta / "fichas.json").exists() else []
        # Uma história exportada de uma vez (botão 📤) traz um «lote»: o lote mais recente substitui as figuras anteriores
        lotes = sorted({f.get("lote") for _, f in itens if f.get("lote")})
        if lotes:
            if len(lotes) > 1:
                print(f"  ↻ {serie}: há {len(lotes)} exportações desta história; fico com a mais recente.")
            velhas = [p for p, f in itens if f.get("lote") != lotes[-1]]
            if velhas:  # tiram-se das transferências para não voltarem a aparecer
                (pasta / "descartadas").mkdir(exist_ok=True)
                for p in velhas:
                    (shutil.move if mover else shutil.copy2)(str(p), pasta / "descartadas" / p.name)
            itens = [(p, f) for p, f in itens if f.get("lote") == lotes[-1]]
            if anteriores:
                print(f"  ↻ {serie}: esta exportação substitui as {len(anteriores)} figura(s) que já lá estavam.")
                for f in anteriores:
                    (figs / f["_ficheiro"]).unlink(missing_ok=True)
                anteriores = []
        elif anteriores and (pasta / "proposta.json").exists():
            print(f"  ↻ {serie}: junto {len(itens)} figura(s) às {len(anteriores)} que já lá estavam (a proposta é refeita).")
        for png, ficha in itens:
            destino = figs / png.name
            (shutil.move if mover else shutil.copy2)(str(png), destino)
            ficha["_ficheiro"] = png.name
            anteriores.append(ficha)
        if len(anteriores) > MAX_SLIDES:
            print(f"  ⚠️  {serie}: {len(anteriores)} figuras; o carrossel leva no máximo {MAX_SLIDES} (fico com as primeiras).")
        fichas = ordenar(anteriores)[:MAX_SLIDES]
        escrever_json(pasta / "fichas.json", fichas)
        construir(pasta, fichas, ligacao)
        feitas.append(pasta)
    return feitas


def construir(pasta: Path, fichas: list[dict], ligacao: bool = True) -> dict:
    """Escreve proposta.json e as figuras com os nomes da proposta; confere e faz a pré-visualização."""
    p = montar(fichas, ligacao)
    for f in pasta.glob("[0-9][0-9]_*.png"):
        f.unlink()
    for i, f in enumerate(fichas, 1):
        shutil.copyfile(pasta / "figuras" / f["_ficheiro"], pasta / nome_figura(i, f))
    escrever_json(pasta / "proposta.json", p)
    mostrar(pasta, p, fichas)
    return p


def mostrar(pasta: Path, p: dict, fichas: list[dict]) -> None:
    print(f"\n📣 {p['serie']}  ({p['categoria']}, capa + {len(p['slides'])} diapositivo(s){', local ' + p['local'] if p.get('local') else ''})")
    print(f"   Capa: {p['capa'].get('titulo')} — {p['capa'].get('onde_quando', '')}")
    if p["capa"].get("numero"):
        print(f"         {p['capa']['numero']} {p['capa'].get('numero_legenda', '')}")
    for i, s in enumerate(p["slides"], 2):
        print(f"   {i:02d}: {s['titulo']}" + (f" · {s['subtitulo']}" if s.get("subtitulo") else ""))
    print("   Texto:\n     " + p["texto"].replace("\n", "\n     "))
    erros = conferir_regras(p, pasta) + conferir_numeros(p, permitidos(fichas))
    for e in erros:
        print(f"   ❌ {e}")
    motivo = validar_no_publicador(pasta)
    print(f"   {'✅ O publicador aceita a proposta.' if motivo is None else '❌ Publicador: ' + motivo}")
    imgs = previsualizar(pasta)
    if imgs:
        print(f"   👀 Pré-visualização: {imgs[0].parent}")
    print(f"   Para entregar: python3 tools/isoline.py entregar {p['serie']}")


def entregar(pasta: Path, propostas: Path, caixa_dir: Path | None = None) -> Path:
    """Confere outra vez (a proposta pode ter sido editada) e entrega na caixa do publicador."""
    p = ler_json(pasta / "proposta.json")
    fichas = ler_json(pasta / "fichas.json")
    horas = min(f.get("validade_horas", 24) for f in fichas)
    carimbar(p, horas)
    escrever_json(pasta / "proposta.json", p)
    erros = conferir_regras(p, pasta) + conferir_numeros(p, permitidos(fichas))
    motivo = validar_no_publicador(pasta)
    if motivo is not None and _python_publicador():
        erros.append(f"publicador: {motivo}")
    if erros:
        raise SystemExit("Não entreguei a proposta:\n  - " + "\n  - ".join(erros))
    if motivo:
        print(f"⚠️  {motivo}")
    ficheiros = {s["figura"]: pasta / s["figura"] for s in p["slides"]}
    final = caixa.propor(p, ficheiros, caixa=caixa_dir)
    arquivo = propostas / "entregues" / p["id"]
    arquivo.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(pasta), arquivo)
    print(f"✅ Entregue ao publicador: {final}\n   O Pedro recebe-a no Telegram. Cópia em {arquivo}")
    return final


def listar(downloads: Path, propostas: Path) -> None:
    boas, stories = figuras_novas(downloads)
    print(f"Figuras novas em {downloads}: {len(boas)}" + (f" (+ {len(stories)} em 9:16 para as stories)" if stories else ""))
    for png, f in boas:
        print(f"  • {png.name}  [{f['serie']}, {f.get('categoria')}]  {f.get('titulo', '')}")
    pendentes = [d for d in sorted(propostas.glob("*")) if (d / "proposta.json").exists()]
    print(f"Propostas por entregar em {propostas}: {len(pendentes)}")
    for d in pendentes:
        p = ler_json(d / "proposta.json")
        print(f"  • {d.name}: {p['capa'].get('titulo')} (capa + {len(p['slides'])})")
    if boas:
        print("\nPróximo passo: python3 tools/isoline.py preparar")


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Propostas do Pulso da Terra para a isoline.earth.")
    ap.add_argument("acao", nargs="?", default="listar", choices=["listar", "preparar", "entregar"])
    ap.add_argument("serie", nargs="?", help="série a entregar (nome da pasta em propostas/)")
    ap.add_argument("--downloads", type=Path, default=downloads_padrao(), help="onde estão as figuras descarregadas")
    ap.add_argument("--propostas", type=Path, default=RAIZ / "propostas", help="onde ficam as propostas preparadas")
    ap.add_argument("--sem-ligacao", action="store_true", help="não juntar ao texto a linha «Explora estes dados no Pulso da Terra»")
    ap.add_argument("--copiar", action="store_true", help="copiar as figuras em vez de as tirar da pasta de transferências")
    a = ap.parse_args(argv)
    if a.acao == "listar":
        listar(a.downloads, a.propostas)
    elif a.acao == "preparar":
        preparar(a.downloads, a.propostas, ligacao=not a.sem_ligacao, mover=not a.copiar)
    else:
        if not a.serie:
            ap.error("diz qual é a série a entregar (python3 tools/isoline.py para as ver)")
        pasta = a.propostas / a.serie
        if not (pasta / "proposta.json").exists():
            raise SystemExit(f"Não há proposta preparada em {pasta}")
        entregar(pasta, a.propostas)


if __name__ == "__main__":
    main()
