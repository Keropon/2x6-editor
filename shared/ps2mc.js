const par = Array.from({ length: 256 }, (_, b) => {
  let p = 0;
  for (; b; b &= b - 1) p ^= 1;
  return p;
});
const cpm = par.map((_, b) => [0x55, 0x33, 0x0f, 0x00, 0xaa, 0xcc, 0xf0].reduce((a, m, i) => a | (par[b & m] << i), 0));

export function ecc(s) {
  let c = 0x77,
    l0 = 0x7f,
    l1 = 0x7f;
  s.forEach((b, i) => {
    c ^= cpm[b];
    if (par[b]) (l0 ^= ~i), (l1 ^= i);
  });
  return [c, l0 & 0x7f, l1 & 0xff];
}

export function openCard(img) {
  const ps = img[40] | (img[41] << 8),
    ppc = img[42] | (img[43] << 8);
  if (String.fromCharCode(...img.subarray(0, 28)) !== "Sony PS2 Memory Card Format " || !ps || !ppc) return null;
  const stride = img.length % (ps + 16) === 0 && (img.length % ps !== 0 || img.length === 0x840000) ? ps + 16 : ps;
  const cs = ps * ppc;
  const at = (o) => Math.floor(o / ps) * stride + (o % ps); // card offset → image offset
  const u32 = (o) => (img[at(o)] | (img[at(o + 1)] << 8) | (img[at(o + 2)] << 16) | (img[at(o + 3)] << 24)) >>> 0;
  const alloc = u32(52),
    root = u32(60),
    n = cs / 4;
  const next = (c) => u32(u32(u32(80 + 4 * Math.floor(c / n / n)) * cs + (Math.floor(c / n) % n) * 4) * cs + (c % n) * 4);
  function span(c) {
    const out = [];
    for (let k = 0; k < 0x10000; k++) {
      for (let i = 0; i < cs; i++) out.push((c + alloc) * cs + i);
      const x = next(c);
      if (x === 0xffffffff || !(x & 0x80000000) || (x & 0x7fffffff) === 0x7fffffff) return out;
      c = x & 0x7fffffff;
    }
    return out;
  }
  const dir = span(root);
  const entries = u32(dir[4]);

  function file(name) {
    for (let i = 0; i < entries; i++) {
      const e = (k) => dir[i * 512 + k];
      const mode = img[at(e(0))] | (img[at(e(1))] << 8);
      const nm = String.fromCharCode(...Array.from({ length: 32 }, (_, k) => img[at(e(64 + k))])).replace(/\0.*$/s, "");
      if (!(mode & 0x8000) || mode & 0x20 || nm !== name) continue;
      const room = span(u32(e(16)));
      const len = () => u32(e(4));
      return {
        room: room.length,
        read: () => Uint8Array.from({ length: len() }, (_, k) => img[at(room[k])]),
        write(bytes) {
          if (bytes.length > room.length) return false;
          const pages = new Set();
          const put = (o, b) => ((img[at(o)] = b), pages.add(Math.floor(o / ps)));
          bytes.forEach((b, k) => put(room[k], b));
          [0, 8, 16, 24].forEach((s, k) => put(e(4 + k), (bytes.length >>> s) & 0xff));
          if (stride > ps)
            for (const p of pages)
              for (let k = 0; k < ps / 128; k++) img.set(ecc(img.subarray(p * stride + k * 128, p * stride + k * 128 + 128)), p * stride + ps + 3 * k);
          return true;
        },
      };
    }
    return null;
  }
  return { file };
}
