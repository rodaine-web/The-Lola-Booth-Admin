export function transparentOpenings(pixels, width, height) {
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(seen.length);
  const openings = [];
  for (let index = 0; index < seen.length; index++) {
    if (seen[index] || pixels[index * 4 + 3] > 30) continue;
    let end = 1, left = width, right = 0, top = height, bottom = 0, edge = false;
    queue[0] = index;
    seen[index] = 1;
    for (let read = 0; read < end; read++) {
      const cell = queue[read], x = cell % width, y = Math.floor(cell / width);
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      if (!x || !y || x === width - 1 || y === height - 1) edge = true;
      for (const next of [x ? cell - 1 : -1, x + 1 < width ? cell + 1 : -1,
        y ? cell - width : -1, y + 1 < height ? cell + width : -1]) {
        if (next < 0 || seen[next] || pixels[next * 4 + 3] > 30) continue;
        seen[next] = 1;
        queue[end++] = next;
      }
    }
    if (!edge && end >= seen.length * .012) openings.push({ left, top, width: right - left + 1, height: bottom - top + 1 });
  }
  return openings.sort((a,b) => Math.abs(a.top - b.top) > height * .025 ? a.top - b.top : a.left - b.left);
}
