// FineTune V5 lab — a mesh with fewer triangles, for phones, where it is drawn small.

/**
 * Corners nearer to each other than `cell` become one. Those that face another way, are of another part (`glass`), or have
 * their place elsewhere in the picture, stay apart. Changes the geometry's index; the rest of it stays as it was.
 */
export function thin(geometry, cell) {
  const { position, uv, normal, glass } = geometry.attributes, idx = geometry.index.array, n = position.count, is = new Uint32Array(n), cells = new Map();
  const face = (i) => {
    if (!normal) return 0;
    const x = normal.getX(i), y = normal.getY(i), z = normal.getZ(i), X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z);
    return X > Y && X > Z ? (x < 0 ? 0 : 1) : Y > Z ? (y < 0 ? 2 : 3) : z < 0 ? 4 : 5;
  };
  for (let i = 0; i < n; i++) {
    const at = (v) => (Math.round(v / cell) + 512) & 1023;
    const key = (at(position.getX(i)) * 1048576 + at(position.getY(i)) * 1024 + at(position.getZ(i))) * 12 + face(i) * 2 + (glass && glass.getX(i) > 0 ? 1 : 0);
    let list = cells.get(key);
    if (!list) cells.set(key, (list = []));
    const same = list.find((j) => !uv || Math.abs(uv.getX(i) - uv.getX(j)) + Math.abs(uv.getY(i) - uv.getY(j)) < 0.04);
    if (same === undefined) list.push(i);
    is[i] = same ?? i;
  }
  let k = 0;
  const into = new idx.constructor(idx.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = is[idx[i]], b = is[idx[i + 1]], c = is[idx[i + 2]];
    if (a === b || b === c || a === c) continue;
    into[k++] = a; into[k++] = b; into[k++] = c;
  }
  geometry.index = new geometry.index.constructor(into.slice(0, k), 1);
  return geometry;
}
