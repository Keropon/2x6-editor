addEventListener("pagereveal", (e) =>
  e.viewTransition?.types.add(document.documentElement.dataset.swipe ?? "forward"),
);

export const $ = (id) => document.getElementById(id);
export const hx = (n, w = 2) => n.toString(16).toUpperCase().padStart(w, "0");
export const clone = (id) => $(id).content.firstElementChild.cloneNode(true);
export function fill(node, data) {
  for (const [k, v] of Object.entries(data)) node.querySelector(`[data-text="${k}"]`).textContent = v;
  return node;
}
export function show(list, ...on) {
  for (const c of list.querySelectorAll("[data-when]")) c.hidden = !on.includes(c.dataset.when);
}

export function toast(key, data = {}) {
  const t = document.querySelector(".toast");
  t.replaceChildren(fill(clone("msg-" + key), data));
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 4500);
}

export const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const CRC32 = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export function crc32(b, from = 0, to = b.length, skip = () => false) {
  let c = 0xffffffff;
  for (let i = from; i < to; i++) c = CRC32[(c ^ (skip(i) ? 0 : b[i])) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function rd(b, o, n, be = false) {
  let v = 0;
  for (let i = 0; i < n; i++) v = v * 256 + b[be ? o + i : o + n - 1 - i];
  return v;
}
export function wr(b, o, n, v, be = false) {
  for (let i = 0; i < n; i++, v = Math.floor(v / 256)) b[be ? o + n - 1 - i : o + i] = v % 256;
}
export const hexdump = (b, label = (o) => hx(o)) =>
  Array.from({ length: Math.ceil(b.length / 16) }, (_, r) =>
    label(r * 16) + "  " + Array.from(b.subarray(r * 16, r * 16 + 16), (x) => hx(x)).join(" "),
  ).join("\n");

export function offer(bytes, name, type = "application/octet-stream") {
  const a = $("download");
  if (a.href) URL.revokeObjectURL(a.href);
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name;
  a.click();
  toast("Saved " + name);
}
export function pickFiles(button, input, onFiles) {
  button.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    if (input.files.length) onFiles([...input.files]);
    input.value = "";
  });
}
export function dropFiles(zones, onFiles) {
  const light = (on) => zones.forEach((z) => z.classList.toggle("over", on));
  addEventListener("dragover", (e) => (e.preventDefault(), light(true)));
  addEventListener("dragleave", () => light(false));
  addEventListener("drop", (e) => {
    e.preventDefault();
    light(false);
    if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
  });
}
export const bytesOf = (file) => file.arrayBuffer().then((ab) => new Uint8Array(ab));

export function bind(root, bytes, changed) {
  const wired = new WeakSet();
  const attr = (c, k) => c.closest(`[data-${k}]`)?.dataset[k];
  function slot(c) {
    const rel = +attr(c, "at"),
      at = rel + +(attr(c, "base") ?? 0),
      size = +(attr(c, "size") ?? 1),
      be = attr(c, "be") != null,
      [shift, width = 1] = (c.dataset.bits ?? `0:${8 * size}`).split(":").map(Number),
      unit = 2 ** shift,
      span = 2 ** width;
    const all = () => rd(bytes(), at, size, be);
    const get = () => Math.floor(all() / unit) % span;
    const set = (n) => wr(bytes(), at, size, all() + (n - get()) * unit, be);
    c.closest("label, .f")?.setAttribute("title", `0x${hx(rel)}` + (c.dataset.bits ? ` bit ${c.dataset.bits}` : ""));
    return { get, set, max: span - 1 };
  }
  function wire(c) {
    const s = slot(c),
      k = +(attr(c, "scale") ?? 1),
      edited = () => changed?.(c);
    if (c.type === "checkbox") {
      c.load = () => (c.checked = !!s.get());
      c.addEventListener("change", () => (s.set(+c.checked), edited()));
    } else if (c.localName === "select") {
      const other = c.querySelector("option[data-other]");
      c.load = () => {
        const v = String(s.get());
        c.value = v;
        if (c.value === v || !other) return;
        other.value = v;
        other.textContent = `Other (${v})`;
        c.value = v;
      };
      c.addEventListener("change", () => (s.set(+c.value), edited()));
    } else {
      c.step = k;
      c.min ||= 0;
      c.max ||= s.max * k;
      c.load = () => {
        c.value = s.get() * k;
        c.classList.remove("bad");
      };
      c.addEventListener("input", () => {
        const n = +c.value;
        const ok = c.value !== "" && Number.isInteger(n / k) && n >= +c.min && n <= +c.max;
        c.classList.toggle("bad", !ok);
        if (ok) s.set(n / k), edited();
      });
      c.addEventListener("blur", () => c.load());
    }
  }
  return function refresh() {
    for (const c of root.querySelectorAll("input:is([type=number], [type=checkbox]), select")) {
      if (!c.closest("[data-at]")) continue;
      if (!wired.has(c)) wire(c), wired.add(c);
      c.load();
    }
  };
}
