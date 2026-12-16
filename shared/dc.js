import { crc32 } from "./base.js";

export const LEN = 0x45, PLAIN = 0x44;

// key 0xDE: LMA and Online cards; 0xDC: the first Dragon Chronicle.
export function scramble(p, key = 0xde) {
  let x = 0;
  for (const b of p) x ^= b;
  const c = new Uint8Array(LEN);
  for (let i = 0; i < PLAIN; i++) c[i] = (((p[0x43 - i] ^ 0xff) + 3 * (i + 1) + x) & 0xff) ^ 0xff;
  c[0x44] = (x + key) & 0xff;
  return c;
}
export function unscramble(c, key = 0xde) {
  const x = (c[0x44] - key) & 0xff,
    p = new Uint8Array(PLAIN);
  let chk = 0;
  for (let i = 0; i < PLAIN; i++) chk ^= p[0x43 - i] = (((c[i] ^ 0xff) - 3 * (i + 1) - x) & 0xff) ^ 0xff;
  return { plain: p, ok: chk === x };
}

const sjis = new TextDecoder("shift_jis");
const SJ = (hi, lo) => sjis.decode(new Uint8Array([hi, lo]));
let SJIS_REV;
export function sjisEncode(s) {
  if (!SJIS_REV) {
    SJIS_REV = new Map();
    for (let hi = 0x81; hi <= 0xef; hi++)
      if (hi < 0xa0 || hi >= 0xe0)
        for (let lo = 0x40; lo <= 0xfc; lo++) if (lo !== 0x7f) SJIS_REV.set(SJ(hi, lo), [hi, lo]);
  }
  const out = [];
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (SJIS_REV.has(ch)) out.push(...SJIS_REV.get(ch));
    else return null;
  }
  return new Uint8Array(out);
}
export const sjisDecode = (b) => sjis.decode(b.subarray(0, b.indexOf(0) < 0 ? b.length : b.indexOf(0)));

const SYM = "　・！ー＝＆＠☆★♪";
function onlineChar(b) {
  if (b >= 1 && b <= 10) return SYM[b - 1];
  if (b >= 0x1a && b < 0x24) return SJ(0x82, b + 0x35);
  if (b >= 0x24 && b < 0x3e) return SJ(0x82, b + 0x3c);
  if (b >= 0x3e && b < 0x58) return SJ(0x82, b + 0x43);
  if (b >= 0x58 && b < 0xab) return SJ(0x82, b + 0x47);
  if (b >= 0xab && b < 0xea) return SJ(0x83, b - 0x6b);
  if (b >= 0xea && b < 0xff) return SJ(0x83, b - 0x6a);
  return null;
}
function lmaChar(b) {
  if (b === 0) return "　";
  if (b >= 1 && b < 0x58) return SJ(0x83, 0x3f + b);
  if (b === 0x58) return "ー";
  if (b >= 0x59 && b < 0x63) return SJ(0x82, b - 0x0a);
  return null;
}
function codec(char, end) {
  const map = new Map();
  for (let b = 0; b < 0xff; b++) {
    const ch = char(b);
    if (ch && ch !== "�" && !map.has(ch)) map.set(ch, b);
  }
  return {
    get(bytes) {
      let s = "";
      for (const b of bytes) {
        if (b === end) break;
        if (b === 0xff) continue;
        s += char(b) ?? "?";
      }
      return s.replace(/　+$/, "");
    },
    put(s, n) {
      const out = new Uint8Array(n).fill(end),
        bad = [];
      [...s.normalize("NFKC").replace(/[!-~]/g, (c) => String.fromCodePoint(c.codePointAt(0) + 0xfee0)).replace(/ /g, "　")]
        .slice(0, n)
        .forEach((ch, i) => (map.has(ch) ? (out[i] = map.get(ch)) : bad.push(ch)));
      return bad.length ? { bad } : { bytes: out };
    },
  };
}
export const onlineName = codec(onlineChar, 0);
export const lmaName = codec(lmaChar, 0xff);

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export function chunks(png) {
  if (!PNG_SIG.every((v, i) => png[i] === v)) return null;
  const v = new DataView(png.buffer, png.byteOffset),
    out = [];
  for (let p = 8; p + 12 <= png.length; ) {
    const n = v.getUint32(p),
      type = String.fromCharCode(...png.subarray(p + 4, p + 8));
    out.push({ type, body: png.subarray(p + 8, p + 8 + n) });
    p += 12 + n;
    if (type === "IEND") break;
  }
  return out;
}
function chunk(type, body) {
  const c = new Uint8Array(12 + body.length),
    v = new DataView(c.buffer);
  v.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) c[4 + i] = type.charCodeAt(i);
  c.set(body, 8);
  v.setUint32(8 + body.length, crc32(c, 4, 8 + body.length));
  return c;
}
export function withTrack(png, track) {
  const parts = [new Uint8Array(PNG_SIG)];
  let done = false;
  for (const c of chunks(png)) {
    if (c.type === "caDt" || (c.type === "IEND" && !done)) {
      if (!done) parts.push(chunk("caDt", new Uint8Array([1, ...track])));
      done = true;
      if (c.type === "caDt") continue;
    }
    parts.push(chunk(c.type, c.body));
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) out.set(p, o), (o += p.length);
  return out;
}
export function readCard(bytes) {
  const cs = chunks(bytes);
  if (cs) {
    const dt = cs.find((c) => c.type === "caDt");
    if (!dt) return { error: "nocadt" };
    if (dt.body[0] !== 1 || dt.body.length < 1 + LEN) return { error: dt.body.length <= 1 ? "blank" : "length", len: dt.body.length - 1 };
    return { track: dt.body.slice(1, 1 + LEN), png: bytes };
  }
  if (bytes.length === LEN || bytes.length === LEN + 1) return { track: bytes.slice(bytes.length - LEN), png: null };
  return { error: "unknown" };
}
