// ElevenLabs에서 생성한 시트를 받아, 투명 영역 기준으로 오브젝트를 하나씩 찾아 public/assets에 webp로 저장
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const OUT = path.resolve("public/assets");
const STRICT = !!process.env.VERCEL;

const SHEETS = [
  {
    name: "rudolphs",
    cols: 3,
    rows: 2,
    size: 480,
    url: "https://elevenlabsusercontent.com/database/workspace/a043c57f40e94db293ef140e44111dd5/content_generation/In0kcNfKdltCJjiBLi20/NWaK0YG1m1X5yluoVkIM/content.png?response-content-disposition=attachment%3B%20filename%3D%22ElevenLabs_image_gpt-image-2-5-sunburst_Original%20mascot_2026-12-19T05%3A51%3A26.png%22%3B%20filename%2A%3DUTF-8%27%27ElevenLabs_image_gpt-image-2-5-sunburst_Original%2520mascot_2026-12-19T05%253A51%253A26.png&Expires=1797832800&KeyName=assets-cdn-key-1&Signature=ea2F_ML_MsUigQhFNpvIwIzX1y0=",
    names: ["r-scarf", "r-santa", "r-beanie", "r-suit", "r-glasses", "_skip"],
  },
  {
    name: "props",
    cols: 4,
    rows: 3,
    size: 480,
    url: "https://elevenlabsusercontent.com/database/workspace/a043c57f40e94db293ef140e44111dd5/content_generation/Kl5jtVF5J7vRa62avqer/zViTPbUKdVErmipctghq/content.png?response-content-disposition=attachment%3B%20filename%3D%22ElevenLabs_image_gpt-image-2-5-sunburst_Winter%20village%20_2026-12-19T05%3A47%3A09.png%22%3B%20filename%2A%3DUTF-8%27%27ElevenLabs_image_gpt-image-2-5-sunburst_Winter%2520village%2520_2026-12-19T05%253A47%253A09.png&Expires=1797832800&KeyName=assets-cdn-key-1&Signature=aeyUq4SNB25B3oxCQgsWTNRLz1M=",
    names: [
      "house-red", "house-cream", "cafe", "pine-tall",
      "pine-small", "lamp", "table", "bench",
      "snowman", "gifts", "mailbox", "signpost",
    ],
  },
  {
    name: "icons",
    cols: 4,
    rows: 4,
    size: 320,
    url: "https://elevenlabsusercontent.com/database/workspace/a043c57f40e94db293ef140e44111dd5/content_generation/TSpbiIiSH4oXhllMyOjB/vHZBqu2DCrSNQ49ygelO/content.png?response-content-disposition=attachment%3B%20filename%3D%22ElevenLabs_image_gpt-image-2-5-sunburst_3D%20app%20icon%20set_2026-12-19T05%3A47%3A13.png%22%3B%20filename%2A%3DUTF-8%27%27ElevenLabs_image_gpt-image-2-5-sunburst_3D%2520app%2520icon%2520set_2026-12-19T05%253A47%253A13.png&Expires=1797832800&KeyName=assets-cdn-key-1&Signature=Bkse60pqY4qOKUrNc_B09IDyhCo=",
    names: [
      "i-cottage", "i-tent", "i-mailbox", "i-bell",
      "i-mugs", "i-heart-gift", "i-stamp", "i-letter",
      "i-sneaker", "i-laptop", "i-popcorn", "i-sax",
      "i-idcard", "i-calendar", "i-sparkle", "i-search",
    ],
  },
];


const PHOTOS = [
  { name: "photo-hero", width: 1920, url: "https://elevenlabsusercontent.com/database/workspace/a043c57f40e94db293ef140e44111dd5/content_generation/omquvgkUfGjMaQvXdPv0/LN7AEighUow2O42SUk2d/content.png?response-content-disposition=attachment%3B%20filename%3D%22ElevenLabs_image_gpt-image-2-5-sunburst_Photorealistic%20_2026-12-19T06%3A13%3A26.png%22%3B%20filename%2A%3DUTF-8%27%27ElevenLabs_image_gpt-image-2-5-sunburst_Photorealistic%2520_2026-12-19T06%253A13%253A26.png&Expires=1797836400&KeyName=assets-cdn-key-1&Signature=VPwE3bHnk9tFa66tLBp5Yrg8WA4=" },
  { name: "photo-mandarin", width: 1200, url: "https://elevenlabsusercontent.com/database/workspace/a043c57f40e94db293ef140e44111dd5/content_generation/us6CDarlX2AlIvQEFz6b/IvAJYnZ5Nr2UvVeTviaM/content.png?response-content-disposition=attachment%3B%20filename%3D%22ElevenLabs_image_gpt-image-2-5-sunburst_Photorealistic%20_2026-12-19T06%3A13%3A33.png%22%3B%20filename%2A%3DUTF-8%27%27ElevenLabs_image_gpt-image-2-5-sunburst_Photorealistic%2520_2026-12-19T06%253A13%253A33.png&Expires=1797836400&KeyName=assets-cdn-key-1&Signature=aMZP6UQV7GESHlxSvF3VY2O8Z50=" },
  { name: "photo-jazz", width: 1600, url: "https://elevenlabsusercontent.com/database/workspace/a043c57f40e94db293ef140e44111dd5/content_generation/mumS8xtXm6wKUJCj9zKC/NglNqs097xuutpKhPMKB/content.png?response-content-disposition=attachment%3B%20filename%3D%22ElevenLabs_image_gpt-image-2-5-sunburst_Photorealistic%20_2026-12-19T06%3A13%3A29.png%22%3B%20filename%2A%3DUTF-8%27%27ElevenLabs_image_gpt-image-2-5-sunburst_Photorealistic%2520_2026-12-19T06%253A13%253A29.png&Expires=1797836400&KeyName=assets-cdn-key-1&Signature=Ii-oOMTs7u2rW6ofW_OH4nJ8wsk=" },
  { name: "photo-cocoa", width: 1200, url: "https://elevenlabsusercontent.com/database/workspace/a043c57f40e94db293ef140e44111dd5/content_generation/4Lb6vX9Ic1SYkebRZO8I/uMVp5Cu3Bz507lV6yVDf/content.png?response-content-disposition=attachment%3B%20filename%3D%22ElevenLabs_image_gpt-image-2-5-sunburst_Photorealistic%20_2026-12-19T06%3A13%3A34.png%22%3B%20filename%2A%3DUTF-8%27%27ElevenLabs_image_gpt-image-2-5-sunburst_Photorealistic%2520_2026-12-19T06%253A13%253A34.png&Expires=1797836400&KeyName=assets-cdn-key-1&Signature=nq5z7-eis-LRXfGl4mDcH7rRT08=" },
];

async function download(url) {
  try {
    const res = await fetch(url);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    console.warn(`fetch ${res.status}`);
  } catch (e) {
    console.warn(`fetch error: ${e.message}`);
  }
  return null;
}

// 흰 배경으로 나온 경우 대비: 가장자리에서 이어진 흰 픽셀만 투명 처리
function keyOutWhite(data, w, h) {
  const isBg = (p) => {
    const i = p * 4;
    if (data[i + 3] < 8) return true;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    return Math.min(r, g, b) > 243 && Math.max(r, g, b) - Math.min(r, g, b) < 10;
  };
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p] || !isBg(p)) continue;
    seen[p] = 1;
    data[p * 4 + 3] = 0;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
}

// 알파 마스크에서 오브젝트 덩어리를 찾고, 격자 칸에 배정(칸을 넘치는 오브젝트도 잘리지 않게)
function findObjects(data, w, h, cols, rows) {
  const S = 4, R = 1;
  const bw = Math.ceil(w / S), bh = Math.ceil(h / S);
  const solid = new Uint8Array(bw * bh);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 40) solid[((y / S) | 0) * bw + ((x / S) | 0)] = 1;
  const grown = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      if (!solid[y * bw + x]) continue;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < bw && ny < bh) grown[ny * bw + nx] = 1;
        }
    }
  const label = new Int32Array(bw * bh).fill(-1);
  const comps = [];
  for (let i = 0; i < bw * bh; i++) {
    if (!grown[i] || label[i] >= 0) continue;
    const cells = [], all = [];
    const st = [i];
    label[i] = comps.length;
    while (st.length) {
      const p = st.pop();
      const x = p % bw, y = (p / bw) | 0;
      all.push(p);
      if (solid[p]) cells.push(p);
      for (const q of [p - 1, p + 1, p - bw, p + bw]) {
        if (q < 0 || q >= bw * bh) continue;
        if ((q === p - 1 && x === 0) || (q === p + 1 && x === bw - 1)) continue;
        if (grown[q] && label[q] < 0) { label[q] = comps.length; st.push(q); }
      }
    }
    if (cells.length) comps.push({ cells, all });
  }
  const cw = bw / cols, ch = bh / rows;
  const boxes = Array.from({ length: cols * rows }, () => ({ x0: 1e9, y0: 1e9, x1: -1, y1: -1, n: 0 }));
  const add = (b, x, y) => { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); b.n++; };
  const owner = new Int16Array(bw * bh).fill(-1);
  const meta = comps.map(({ cells }) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, sx = 0, sy = 0;
    for (const p of cells) { const x = p % bw, y = (p / bw) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); sx += x; sy += y; }
    return { x0, y0, x1, y1, cx: sx / cells.length, cy: sy / cells.length, area: cells.length };
  });
  const maxArea = Math.max(...meta.map((m) => m.area));
  const cellOf = (x, y) => Math.min(rows - 1, (y / ch) | 0) * cols + Math.min(cols - 1, (x / cw) | 0);
  const home = new Array(comps.length);
  // 1) 큰 덩어리: 무게중심이 있는 칸
  meta.forEach((m, k) => { if (m.area >= maxArea * 0.05) home[k] = cellOf(m.cx, m.cy); });
  // 2) 작은 조각: 가장 가까운 큰 덩어리를 따라감
  meta.forEach((m, k) => {
    if (home[k] !== undefined) return;
    let best = -1, bd = 1e18;
    meta.forEach((b, j) => {
      if (home[j] === undefined || j === k) return;
      const dx = Math.max(b.x0 - m.cx, 0, m.cx - b.x1), dy = Math.max(b.y0 - m.cy, 0, m.cy - b.y1);
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = j; }
    });
    home[k] = best >= 0 ? home[best] : cellOf(m.cx, m.cy);
  });
  // 붙어 버린 덩어리: 깎아서(erosion) 갈라지면 조각별 칸을 정하고, 원래 영역으로 다시 키움
  const splitMerged = (all) => {
    const inC = new Uint8Array(bw * bh);
    for (const p of all) inC[p] = 1;
    let cur = inC;
    for (let it = 0; it < 10; it++) {
      const next = new Uint8Array(bw * bh);
      for (const p of all) {
        if (!cur[p]) continue;
        const x = p % bw;
        if (x > 0 && x < bw - 1 && cur[p - 1] && cur[p + 1] && cur[p - bw] && cur[p + bw]) next[p] = 1;
      }
      cur = next;
      // 조각 라벨링
      const lab = new Int32Array(bw * bh).fill(-1);
      const seeds = [];
      for (const p of all) {
        if (!cur[p] || lab[p] >= 0) continue;
        const st = [p], piece = [];
        lab[p] = seeds.length;
        while (st.length) {
          const q = st.pop(); piece.push(q);
          const qx = q % bw;
          for (const n of [q - 1, q + 1, q - bw, q + bw]) {
            if (n < 0 || n >= bw * bh || (n === q - 1 && qx === 0) || (n === q + 1 && qx === bw - 1)) continue;
            if (cur[n] && lab[n] < 0) { lab[n] = seeds.length; st.push(n); }
          }
        }
        seeds.push(piece);
      }
      const big = seeds.filter((pc) => pc.length >= 6);
      if (big.length < 2) { if (!big.length) break; continue; }
      // 조각별 칸 → 원래 영역으로 BFS 확장
      const own = new Int16Array(bw * bh).fill(-1);
      const queue = [];
      for (const pc of big) {
        let sx = 0, sy = 0;
        for (const q of pc) { sx += q % bw; sy += (q / bw) | 0; }
        const cell = cellOf(sx / pc.length, sy / pc.length);
        for (const q of pc) { own[q] = cell; queue.push(q); }
      }
      for (let h = 0; h < queue.length; h++) {
        const q = queue[h], qx = q % bw;
        for (const n of [q - 1, q + 1, q - bw, q + bw]) {
          if (n < 0 || n >= bw * bh || (n === q - 1 && qx === 0) || (n === q + 1 && qx === bw - 1)) continue;
          if (inC[n] && own[n] < 0) { own[n] = own[q]; queue.push(n); }
        }
      }
      return own;
    }
    return null;
  };
  comps.forEach(({ all }, k) => {
    const m = meta[k];
    const merged = m.x1 - m.x0 > cw * 1.25 || m.y1 - m.y0 > ch * 1.25;
    const split = merged ? splitMerged(all) : null;
    for (const p of all) {
      const x = p % bw, y = (p / bw) | 0;
      const cell = split && split[p] >= 0 ? split[p] : merged ? cellOf(x, y) : home[k];
      owner[p] = cell;
      if (solid[p]) add(boxes[cell], x, y);
    }
  });
  if (boxes.some((b) => !b.n)) return null;
  return {
    owner, bw, S,
    boxes: boxes.map((b) => ({ left: b.x0 * S, top: b.y0 * S, right: Math.min(w, (b.x1 + 1) * S), bottom: Math.min(h, (b.y1 + 1) * S) })),
  };
}

async function placeholder(file) {
  await sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).webp().toFile(file);
}

await fs.mkdir(OUT, { recursive: true });

const force = process.argv.includes("--force");
for (const sheet of SHEETS) {
  const exists = await Promise.all(sheet.names.filter((n) => !n.startsWith("_")).map((n) => fs.stat(path.join(OUT, `${n}.webp`)).then((s) => s.size > 200).catch(() => false)));
  if (!force && exists.every(Boolean)) { console.log(`- ${sheet.name}: 이미 있음 (다시 받으려면 npm run assets -- --force)`); continue; }
  const raw = await download(sheet.url);
  if (!raw) {
    if (STRICT) throw new Error(`sheet download failed: ${sheet.name}`);
    console.warn(`! ${sheet.name}: 다운로드 실패 — 빈 이미지로 대체`);
    for (const n of sheet.names.filter((n) => !n.startsWith("_"))) await placeholder(path.join(OUT, `${n}.webp`));
    continue;
  }
  const { data, info } = await sharp(raw).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  keyOutWhite(data, info.width, info.height);
  const found = findObjects(data, info.width, info.height, sheet.cols, sheet.rows);
  if (!found) throw new Error(`${sheet.name}: 오브젝트 ${sheet.names.length}개를 찾지 못했습니다`);
  const { boxes, owner, bw, S } = found;
  for (let i = 0; i < boxes.length; i++) {
    if (sheet.names[i].startsWith("_")) continue; // 쓰지 않는 칸(로고 포함 등)
    // 이 칸에 속하지 않는 픽셀(옆 오브젝트 조각)은 지움
    const own = Buffer.from(data);
    for (let y = 0; y < info.height; y++)
      for (let x = 0; x < info.width; x++)
        if (owner[((y / S) | 0) * bw + ((x / S) | 0)] !== i) own[(y * info.width + x) * 4 + 3] = 0;
    const base = sharp(own, { raw: info });
    const b = boxes[i], pad = 6;
    const left = Math.max(0, b.left - pad), top = Math.max(0, b.top - pad);
    const width = Math.min(info.width, b.right + pad) - left;
    const height = Math.min(info.height, b.bottom + pad) - top;
    await base.clone()
      .extract({ left, top, width, height })
      .resize(sheet.size, sheet.size, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90, alphaQuality: 100 })
      .toFile(path.join(OUT, `${sheet.names[i]}.webp`));
  }
  console.log(`✓ ${sheet.name}: ${boxes.length}개`);
}

// 랜딩용 실사 이미지(AI 생성 연출 이미지)
for (const p of PHOTOS) {
  const file = path.join(OUT, `${p.name}.webp`);
  const ok = await fs.stat(file).then((s) => s.size > 200).catch(() => false);
  if (ok && !force) continue;
  const raw = await download(p.url);
  if (!raw) {
    if (STRICT) throw new Error(`photo download failed: ${p.name}`);
    console.warn(`! ${p.name}: 다운로드 실패 — 빈 이미지로 대체`);
    await placeholder(file);
    continue;
  }
  await sharp(raw).resize({ width: p.width, withoutEnlargement: true }).webp({ quality: 82 }).toFile(file);
  console.log(`✓ ${p.name}`);
}
