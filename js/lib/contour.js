// Grelhas regulares lat/lon, interpolação e isolinhas (marching squares).
// Uma grelha é { lats: number[] (crescente), lons: number[] (crescente), v: number[][] } com v[i][j] em (lats[i], lons[j]); NaN = sem dados.

export function makeGrid(lats, lons, valueAt) {
  return { lats, lons, v: lats.map((la) => lons.map((lo) => valueAt(la, lo))) };
}

/** Acrescenta uma coluna em lon+360 igual à primeira (para as linhas atravessarem ±180°). */
export function wrapLon(g) {
  const step = g.lons[1] - g.lons[0];
  if (g.lons.at(-1) + step - g.lons[0] !== 360) return g;
  return { lats: g.lats, lons: [...g.lons, g.lons[0] + 360], v: g.v.map((r) => [...r, r[0]]) };
}

const finite = Number.isFinite;

/** Interpolação bilinear que ignora vizinhos sem dados (NaN). */
export function upsampleBilinear(g, f) {
  const lats = [], lons = [];
  for (let i = 0; i < (g.lats.length - 1) * f + 1; i++) lats.push(g.lats[0] + (i / f) * (g.lats[1] - g.lats[0]));
  for (let j = 0; j < (g.lons.length - 1) * f + 1; j++) lons.push(g.lons[0] + (j / f) * (g.lons[1] - g.lons[0]));
  const v = lats.map((_, i) => lons.map((__, j) => {
    const i0 = Math.min(Math.floor(i / f), g.lats.length - 2), j0 = Math.min(Math.floor(j / f), g.lons.length - 2);
    const ty = i / f - i0, tx = j / f - j0;
    const pts = [[g.v[i0][j0], (1 - ty) * (1 - tx)], [g.v[i0][j0 + 1], (1 - ty) * tx], [g.v[i0 + 1][j0], ty * (1 - tx)], [g.v[i0 + 1][j0 + 1], ty * tx]];
    let s = 0, w = 0;
    for (const [val, wt] of pts) if (finite(val) && wt > 1e-9) { s += val * wt; w += wt; }
    return w > 0.25 ? s / w : NaN;
  }));
  return { lats, lons, v };
}

/** Interpolação bicúbica (Catmull-Rom) para campos completos (sem NaN), como a pressão. */
export function upsampleBicubic(g, f) {
  const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  const R = g.lats.length, C = g.lons.length;
  const at = (i, j) => g.v[Math.max(0, Math.min(R - 1, i))][Math.max(0, Math.min(C - 1, j))];
  const lats = [], lons = [];
  for (let i = 0; i < (R - 1) * f + 1; i++) lats.push(g.lats[0] + (i / f) * (g.lats[1] - g.lats[0]));
  for (let j = 0; j < (C - 1) * f + 1; j++) lons.push(g.lons[0] + (j / f) * (g.lons[1] - g.lons[0]));
  const v = lats.map((_, i) => lons.map((__, j) => {
    const i0 = Math.min(Math.floor(i / f), R - 2), j0 = Math.min(Math.floor(j / f), C - 2);
    const ty = i / f - i0, tx = j / f - j0;
    const rows = [-1, 0, 1, 2].map((di) => cr(at(i0 + di, j0 - 1), at(i0 + di, j0), at(i0 + di, j0 + 1), at(i0 + di, j0 + 2), tx));
    return cr(rows[0], rows[1], rows[2], rows[3], ty);
  }));
  return { lats, lons, v };
}

/** Isolinhas de um nível: devolve linhas [[lon, lat], ...]. */
export function contour(g, levelIn) {
  // Desvia ligeiramente o nível para que nenhum nó fique exatamente sobre ele (evita segmentos degenerados).
  const level = levelIn + 1e-7 * (Math.abs(levelIn) || 1);
  const segs = [];
  const { lats, lons, v } = g;
  const lerp = (a, b, va, vb) => a + ((level - va) / (vb - va)) * (b - a);
  for (let i = 0; i < lats.length - 1; i++) {
    for (let j = 0; j < lons.length - 1; j++) {
      const a = v[i][j], b = v[i][j + 1], c = v[i + 1][j + 1], d = v[i + 1][j];
      if (![a, b, c, d].every(finite)) continue;
      const idx = (a > level ? 1 : 0) | (b > level ? 2 : 0) | (c > level ? 4 : 0) | (d > level ? 8 : 0);
      if (idx === 0 || idx === 15) continue;
      const y0 = lats[i], y1 = lats[i + 1], x0 = lons[j], x1 = lons[j + 1];
      const bottom = () => [lerp(x0, x1, a, b), y0];
      const right = () => [x1, lerp(y0, y1, b, c)];
      const top = () => [lerp(x0, x1, d, c), y1];
      const left = () => [x0, lerp(y0, y1, a, d)];
      const center = (a + b + c + d) / 4 > level;
      switch (idx) {
        case 1: case 14: segs.push([left(), bottom()]); break;
        case 2: case 13: segs.push([bottom(), right()]); break;
        case 3: case 12: segs.push([left(), right()]); break;
        case 4: case 11: segs.push([right(), top()]); break;
        case 6: case 9: segs.push([bottom(), top()]); break;
        case 7: case 8: segs.push([left(), top()]); break;
        case 5: if (center) { segs.push([left(), top()], [bottom(), right()]); } else { segs.push([left(), bottom()], [right(), top()]); } break;
        case 10: if (center) { segs.push([left(), bottom()], [right(), top()]); } else { segs.push([left(), top()], [bottom(), right()]); } break;
        default: break;
      }
    }
  }
  return joinSegments(segs);
}

function joinSegments(all) {
  const key = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  const segs = all.filter((s) => key(s[0]) !== key(s[1])); // descarta segmentos de comprimento ~0
  const byEnd = new Map();
  const add = (k, idx) => { if (!byEnd.has(k)) byEnd.set(k, []); byEnd.get(k).push(idx); };
  segs.forEach((s, i) => { add(key(s[0]), i); add(key(s[1]), i); });
  const used = new Uint8Array(segs.length);
  const take = (p) => {
    for (const idx of byEnd.get(key(p)) ?? []) {
      if (used[idx]) continue;
      used[idx] = 1;
      const s = segs[idx];
      return key(s[0]) === key(p) ? s[1] : s[0];
    }
    return null;
  };
  const lines = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const line = [segs[i][0], segs[i][1]];
    let n;
    while ((n = take(line.at(-1)))) line.push(n);
    while ((n = take(line[0]))) line.unshift(n);
    lines.push(line);
  }
  return lines;
}

/** Máximos ou mínimos locais numa janela (2r+1)×(2r+1), com a longitude a dar a volta ao globo. */
export function extrema(g, r, kind = 'max', wrap = true) {
  const out = [];
  const R = g.lats.length, C = g.lons.length;
  const better = kind === 'max' ? (x, y) => x > y : (x, y) => x < y;
  for (let i = 0; i < R; i++) {
    for (let j = 0; j < C; j++) {
      const val = g.v[i][j];
      if (!finite(val)) continue;
      let ok = true;
      for (let di = -r; di <= r && ok; di++) {
        const ii = i + di;
        if (ii < 0 || ii >= R) continue;
        for (let dj = -r; dj <= r; dj++) {
          if (!di && !dj) continue;
          let jj = j + dj;
          if (wrap) jj = (jj + C) % C; else if (jj < 0 || jj >= C) continue;
          const o = g.v[ii][jj];
          if (finite(o) && (better(o, val) || (o === val && (ii * C + jj) < (i * C + j)))) { ok = false; break; }
        }
      }
      if (ok) out.push({ lat: g.lats[i], lon: g.lons[j], value: val });
    }
  }
  return out;
}

/** Normaliza longitudes de uma linha para [-180, 180] e parte-a onde salta. */
export function normalizeLine(line) {
  const norm = line.map(([x, y]) => [((((x + 180) % 360) + 360) % 360) - 180, y]);
  const parts = [[]];
  norm.forEach((p, k) => {
    if (k && Math.abs(p[0] - norm[k - 1][0]) > 180) parts.push([]);
    parts.at(-1).push(p);
  });
  return parts.filter((p) => p.length > 1);
}
