export function el(parent, tag, cls = "", value) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value != null) node.textContent = value;
  parent?.append(node);
  return node;
}
export function button(parent, title, fn, cls = "") {
  const b = el(parent, "button", cls, title);
  b.type = "button";
  b.onclick = fn;
  return b;
}
export function input(parent, title, type, value = "", attrs = {}) {
  const label = el(parent, "label", "field", title);
  const area = type === "textarea" || type === "select";
  const node = el(label, area ? type : "input");
  if (!area) node.type = type;
  Object.assign(node, { value, ...attrs });
  return node;
}
export function submit(form, title) {
  const b = el(form, "button", "primary", title);
  b.type = "submit";
  return b;
}
export const hint = (p, t) => el(p, "p", "hint", t);
let timer;
const modal = document.querySelector("#modal"),
  notice = document.querySelector("#notice");
export function notify(t) {
  clearTimeout(timer);
  const n = modal.open ? modal.querySelector(".feedback") : notice;
  n.textContent = t;
  timer = setTimeout(() => {
    n.textContent = "";
  }, 5500);
}
let dispose;
export function close() {
  dispose?.();
  dispose = null;
  modal.close();
  modal.replaceChildren();
}
export function dialog(title, cleanup) {
  if (modal.open) close();
  dispose = cleanup;
  const bar = el(modal, "div", "row between");
  el(bar, "h2", "", title).id = "modal-title";
  button(bar, "×", close, "cross").setAttribute("aria-label", "Закрыть окно");
  const form = el(modal, "form");
  form.autocomplete = "off";
  el(modal, "div", "feedback").setAttribute("role", "status");
  modal.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  modal.showModal();
  modal.scrollTop = 0;
  return form;
}
export function download(data, type, filename) {
  const a = el(document.body, "a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = filename;
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Original etched expression stamps, numbered from low to high.
export function face(parent, mood, n) {
  const stamp = el(parent, "span", "face m" + n);
  stamp.setAttribute("aria-hidden", "true");
  if (mood.icon) {
    stamp.textContent = mood.icon;
    return;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  const path = (d, width) => {
    const p = document.createElementNS(svg.namespaceURI, "path");
    p.setAttribute("d", d);
    p.setAttribute("stroke-width", width);
    svg.append(p);
  };
  path("M32 3a29 29 0 1 1 0 58a29 29 0 1 1 0-58Z", 2);
  path(
    n === 5 ? "M17 26q5-9 10 0M37 26q5-9 10 0" : n === 1 ? "M17 22l10 5M47 22l-10 5" : "M22 23v4M42 23v4",
    3.5
  );
  path(
    [
      "",
      "M18 45Q32 26 46 45",
      "M20 43Q32 34 44 43",
      "M20 40H44",
      "M19 38Q32 50 45 38",
      "M16 36Q32 59 48 36Z",
    ][n],
    3
  );
  stamp.append(svg);
}
