/** Only promote a layer when its animation value changes. One timer serves the entire page. */
const previous = new WeakMap<HTMLElement, string | number>();
const moving = new Map<HTMLElement, number>();
let timer = 0;

function settle() {
  const now = performance.now();
  for (const [el, until] of moving) {
    if (until > now && el.isConnected && !document.hidden) continue;
    el.style.removeProperty("will-change");
    moving.delete(el);
  }
  timer = moving.size ? window.setTimeout(settle, 80) : 0;
}

export function motionHint(el: HTMLElement, value: string | number, properties = "transform") {
  const last = previous.get(el);
  if (last === value) return;
  previous.set(el, value);
  if (last === undefined || document.hidden) return;
  if (!moving.has(el)) el.style.willChange = properties;
  moving.set(el, performance.now() + 100);
  if (!timer) timer = window.setTimeout(settle, 110);
}

export function moveLayer(el: HTMLElement, transform: string) {
  motionHint(el, transform);
  el.style.transform = transform;
}
