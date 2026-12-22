/**
 * Writes a picture as a PNG of 256 colours, chosen for that picture alone: a quarter of the
 * size of a full PNG, and of toys in five or six paints nobody sees the difference.
 */
export async function encodePng(image: ImageData): Promise<Blob> {
  const { width, height } = image,
    count = width * height;
  // Colours weigh as much as they cover, so work with premultiplied ones.
  const pixels = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const alpha = image.data[i * 4 + 3];
    for (let c = 0; c < 3; c++) pixels[i * 4 + c] = (image.data[i * 4 + c] * alpha) / 255;
    pixels[i * 4 + 3] = alpha;
  }
  const palette = choose(pixels, 256);
  const nearest = finder(palette);

  // Half-strength error diffusion hides the steps of long gradients without a grain.
  const rows = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const flat = pixels[i + 3] <= 0 || image.data[i + 3] === 0;
      const best = flat
        ? nearest(0, 0, 0, 0)
        : nearest(pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]);
      rows[y * (width + 1) + 1 + x] = best;
      if (image.data[i + 3] < 255) continue;
      for (let c = 0; c < 3; c++) {
        const off = (pixels[i + c] - palette[best * 4 + c]) * 0.5;
        for (const [dx, dy, share] of SPREAD) {
          const [u, v] = [x + dx, y + dy];
          if (u < 0 || u >= width || v >= height) continue;
          const j = (v * width + u) * 4;
          if (image.data[j + 3] === 255) pixels[j + c] += off * share;
        }
      }
    }

  const head = new Uint8Array(13),
    view = new DataView(head.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  head.set([8, 3, 0, 0, 0], 8);
  const colors = new Uint8Array(768),
    alphas = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const alpha = Math.round(palette[i * 4 + 3]);
    alphas[i] = alpha;
    for (let c = 0; c < 3; c++)
      colors[i * 3 + c] = alpha
        ? Math.max(0, Math.min(255, Math.round((palette[i * 4 + c] * 255) / palette[i * 4 + 3])))
        : 0;
  }
  const packed = new Response(
    new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate')),
  );
  return new Blob(
    [
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head),
      chunk('PLTE', colors),
      chunk('tRNS', alphas),
      chunk('IDAT', new Uint8Array(await packed.arrayBuffer())),
      chunk('IEND', new Uint8Array()),
    ],
    { type: 'image/png' },
  );
}

const SPREAD = [
  [1, 0, 7 / 16],
  [-1, 1, 3 / 16],
  [0, 1, 5 / 16],
  [1, 1, 1 / 16],
];

/** Splits the colours where they vary most, then lets every entry settle in its middle. */
function choose(pixels: Float32Array, size: number) {
  const seen = new Map<number, number[]>();
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, a] = pixels.subarray(i, i + 4);
    const key = ((r >> 2) << 18) | ((g >> 2) << 12) | ((b >> 2) << 6) | (a >> 2);
    const sum = seen.get(key);
    if (sum) [r, g, b, a, 1].forEach((v, k) => (sum[k] += v));
    else seen.set(key, [r, g, b, a, 1]);
  }
  // Rare colours such as a lamp count for more than their few pixels.
  const colors = [...seen.values()].map(([r, g, b, a, n]) => [
    r / n,
    g / n,
    b / n,
    a / n,
    Math.sqrt(n),
  ]);
  const spread = (box: number[][]) => {
    let [widest, axis] = [-1, 0];
    const weight = box.reduce((sum, c) => sum + c[4], 0);
    for (let k = 0; k < 4; k++) {
      const mean = box.reduce((sum, c) => sum + c[k] * c[4], 0) / weight;
      const off = box.reduce((sum, c) => sum + (c[k] - mean) ** 2 * c[4], 0);
      if (off > widest) [widest, axis] = [off, k];
    }
    return { box, axis, widest };
  };
  const boxes = [spread(colors)];
  while (boxes.length < size) {
    const most = boxes.reduce((a, b) => (b.widest > a.widest ? b : a));
    if (most.widest <= 0) break;
    const { box, axis } = most;
    box.sort((a, b) => a[axis] - b[axis]);
    const mean =
      box.reduce((sum, c) => sum + c[axis] * c[4], 0) / box.reduce((sum, c) => sum + c[4], 0);
    const cut = Math.max(
      1,
      Math.min(
        box.length - 1,
        box.findIndex((c) => c[axis] > mean),
      ),
    );
    boxes.splice(boxes.indexOf(most), 1, spread(box.slice(0, cut)), spread(box.slice(cut)));
  }
  const palette = new Float32Array(size * 4);
  const settle = (groups: number[][][]) =>
    groups.forEach((group, i) => {
      const weight = group.reduce((sum, c) => sum + c[4], 0);
      if (weight)
        for (let k = 0; k < 4; k++)
          palette[i * 4 + k] = group.reduce((sum, c) => sum + c[k] * c[4], 0) / weight;
    });
  settle(boxes.map(({ box }) => box));
  for (let round = 0; round < 6; round++) {
    const nearest = finder(palette),
      groups: number[][][] = Array.from({ length: size }, () => []);
    for (const c of colors) groups[nearest(c[0], c[1], c[2], c[3])].push(c);
    settle(groups);
  }
  // Nothing and full cover stay exactly that.
  for (let i = 0; i < size; i++) if (palette[i * 4 + 3] > 251) palette[i * 4 + 3] = 255;
  palette.fill(0, 0, 4);
  return palette;
}

function finder(palette: Float32Array) {
  return (r: number, g: number, b: number, a: number) => {
    let [best, least] = [0, Infinity];
    for (let i = 0; i < palette.length; i += 4) {
      const off =
        (r - palette[i]) ** 2 +
        (g - palette[i + 1]) ** 2 +
        (b - palette[i + 2]) ** 2 +
        (a - palette[i + 3]) ** 2;
      if (off < least) [best, least] = [i / 4, off];
    }
    return best;
  };
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function chunk(name: string, data: Uint8Array) {
  const out = new Uint8Array(data.length + 12),
    view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = name.charCodeAt(i);
  out.set(data, 8);
  let sum = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) sum = TABLE[(sum ^ out[i]) & 255] ^ (sum >>> 8);
  view.setUint32(data.length + 8, (sum ^ 0xffffffff) >>> 0);
  return out;
}
