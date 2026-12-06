// Undo steps of the tweak mode. Each step holds the live elements it changed, so undo works
// until the document reloads; a reload clears the history.

export interface Change {
  label: string;
  undo(): void;
  redo(): void;
}

export type StyleValues = Record<string, string>;

export function captureStyle(element: HTMLElement, properties: string[]) {
  const values: StyleValues = {};
  for (const property of properties)
    values[property] = element.style.getPropertyValue(property);
  return values;
}

export function applyStyle(element: HTMLElement, values: StyleValues) {
  for (const [property, value] of Object.entries(values)) {
    if (value) element.style.setProperty(property, value);
    else element.style.removeProperty(property);
  }
}

// The step for a change already shown in the document, like the end of a drag.
export function styleChange(
  element: HTMLElement,
  before: StyleValues,
  after: StyleValues,
  label: string,
): Change {
  return {
    label,
    undo: () => applyStyle(element, before),
    redo: () => applyStyle(element, after),
  };
}

// Applies new values now and returns the step that undoes them.
export function setStyle(
  element: HTMLElement,
  after: StyleValues,
  label: string,
): Change {
  const before = captureStyle(element, Object.keys(after));
  applyStyle(element, after);
  return styleChange(element, before, after, label);
}

export function moveElement(
  element: HTMLElement,
  before: Element | null,
): Change | null {
  const parent = element.parentElement;
  if (!parent) return null;
  const oldNext = element.nextElementSibling;
  if (before === element || before === oldNext) return null;
  parent.insertBefore(element, before);
  return {
    label: "Move",
    undo: () => parent.insertBefore(element, oldNext),
    redo: () => parent.insertBefore(element, before),
  };
}

export function removeElement(element: HTMLElement): Change | null {
  const parent = element.parentElement;
  if (!parent) return null;
  const next = element.nextSibling;
  element.remove();
  return {
    label: "Delete",
    undo: () => parent.insertBefore(element, next),
    redo: () => element.remove(),
  };
}

export function textChange(
  element: HTMLElement,
  before: string,
  after: string,
): Change {
  return {
    label: "Edit text",
    undo: () => {
      element.innerHTML = before;
    },
    redo: () => {
      element.innerHTML = after;
    },
  };
}

export function createHistory() {
  const done: Change[] = [];
  const undone: Change[] = [];
  return {
    push(change: Change | null) {
      if (!change) return false;
      done.push(change);
      undone.length = 0;
      if (done.length > 200) done.shift();
      return true;
    },
    undo() {
      const change = done.pop();
      if (!change) return false;
      change.undo();
      undone.push(change);
      return true;
    },
    redo() {
      const change = undone.pop();
      if (!change) return false;
      change.redo();
      done.push(change);
      return true;
    },
    clear() {
      done.length = 0;
      undone.length = 0;
    },
    get canUndo() {
      return done.length > 0;
    },
    get canRedo() {
      return undone.length > 0;
    },
  };
}

export type History = ReturnType<typeof createHistory>;
