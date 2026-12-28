import type { KeyId } from "~/features/shortcuts/keys";
import { KEY_IDS, keyInfo, pressName } from "~/features/shortcuts/keys";

export type Handlers = Partial<Record<KeyId, () => void>>;

const PAUSE = 2000;

// What the pages on the screen can do now. Later layers win.
const layers: { current: Handlers }[] = [];
const listeners = new Set<() => void>();
let started = "";
let timer = 0;

export function addLayer(layer: { current: Handlers }) {
  layers.push(layer);
  return () => {
    layers.splice(layers.indexOf(layer), 1);
  };
}

export function handlerOf(id: KeyId) {
  return layers.findLast((layer) => layer.current[id])?.current[id];
}

/** The first key of a pair like "g i", while the second one is awaited. */
export const startedKey = () => started;

export function onStartedKey(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setStarted(value: string) {
  window.clearTimeout(timer);
  if (value) timer = window.setTimeout(() => setStarted(""), PAUSE);
  if (value === started) return;
  started = value;
  for (const listener of listeners) listener();
}

/** Gives the arrow keys, Page Down and Space back to the page that scrolls. */
export function focusPage() {
  document.querySelector<HTMLElement>("[data-page]")?.focus();
}

const FIELDS = "input, textarea, select, [contenteditable=true]";

export function onPress(event: KeyboardEvent) {
  const name = pressName(event);
  if (!name || event.defaultPrevented || event.isComposing) return;
  // The mail sits in a frame, so its elements belong to another window and instanceof does not work.
  const target = event.target as HTMLElement | null;
  const field = target?.closest?.<HTMLElement>(FIELDS);
  if (document.querySelector("[role=dialog]") && name !== "mod+k") return;
  if (field && name === "Escape") {
    event.preventDefault();
    field.blur();
    focusPage();
    return;
  }
  // Enter and Space press the button that has the focus.
  if (/^(Enter| )$/.test(name) && target?.closest?.("button, a, summary"))
    return;
  const both = started ? `${started} ${name}` : name;
  const usable = KEY_IDS.filter(
    (id) => handlerOf(id) && (!field || keyInfo(id).inFields),
  );
  const id = usable.find((item) => keyInfo(item).keys.includes(both));
  if (id) {
    event.preventDefault();
    setStarted("");
    if (!event.repeat || keyInfo(id).repeats) handlerOf(id)!();
    return;
  }
  const starts = usable.some((item) =>
    keyInfo(item).keys.some((keys) => keys.startsWith(`${both} `)),
  );
  setStarted(starts ? both : "");
}
