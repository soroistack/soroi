import type { Rect } from "~/features/tweak/tweak-dom";
import type { Change } from "~/features/tweak/tweak-history";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  dropTarget,
  hasEditableText,
  isSelectable,
  selectableFrom,
  snap,
} from "~/features/tweak/tweak-dom";
import {
  captureStyle,
  createHistory,
  moveElement,
  removeElement,
  setStyle,
  styleChange,
  textChange,
} from "~/features/tweak/tweak-history";

interface Drag {
  element: HTMLElement;
  startX: number;
  startY: number;
  moved: boolean;
  positioned: boolean;
  startLeft: number;
  startTop: number;
  before: Record<string, string>;
}

function isTyping(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  if (!element?.tagName) return false;
  return (
    ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName) ||
    element.isContentEditable
  );
}

// The tweak session of one loaded document: selection, drags, text edits and undo.
// `onChange` runs after every step, so the page can save.
export function useTweak(onChange: () => void) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [doc, setDoc] = useState<Document | null>(null);
  const [selected, setSelected] = useState<HTMLElement | null>(null);
  const [hovered, setHovered] = useState<HTMLElement | null>(null);
  const [editing, setEditing] = useState<HTMLElement | null>(null);
  const [dropLine, setDropLine] = useState<Rect | null>(null);
  const [, setTick] = useState(0);
  const [history] = useState(createHistory);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const refresh = useCallback(() => setTick((tick) => tick + 1), []);

  const commit = useCallback(
    (change: Change | null) => {
      if (!history.push(change)) return;
      refresh();
      onChangeRef.current();
    },
    [history, refresh],
  );

  const undo = useCallback(() => {
    if (history.undo()) {
      refresh();
      onChangeRef.current();
    }
  }, [history, refresh]);

  const redo = useCallback(() => {
    if (history.redo()) {
      refresh();
      onChangeRef.current();
    }
  }, [history, refresh]);

  const onLoad = useCallback(() => {
    history.clear();
    setSelected(null);
    setHovered(null);
    setEditing(null);
    setDoc(frameRef.current?.contentDocument ?? null);
  }, [history]);

  const finishText = useCallback(
    (element: HTMLElement, before: string) => {
      element.removeAttribute("contenteditable");
      element.removeAttribute("spellcheck");
      setEditing(null);
      const after = element.innerHTML;
      if (after !== before) commit(textChange(element, before, after));
      else refresh();
    },
    [commit, refresh],
  );

  const editText = useCallback(
    (element: HTMLElement) => {
      if (!hasEditableText(element)) return false;
      const before = element.innerHTML;
      element.setAttribute("contenteditable", "true");
      element.setAttribute("spellcheck", "false");
      element.focus();
      setEditing(element);
      setSelected(element);
      const stop = (event: Event) => {
        if (event.type === "keydown") {
          const key = (event as KeyboardEvent).key;
          const shift = (event as KeyboardEvent).shiftKey;
          if (key !== "Escape" && !(key === "Enter" && !shift)) return;
          event.preventDefault();
        }
        element.removeEventListener("keydown", stop);
        element.removeEventListener("blur", stop);
        finishText(element, before);
      };
      element.addEventListener("keydown", stop);
      element.addEventListener("blur", stop);
      return true;
    },
    [finishText],
  );

  const selectParent = useCallback(() => {
    const parent = selected?.parentElement;
    setSelected(parent && isSelectable(parent) ? parent : null);
  }, [selected]);

  const remove = useCallback(() => {
    if (!selected || selected.tagName === "BODY") return;
    const parent = selected.parentElement;
    commit(removeElement(selected));
    setSelected(parent && isSelectable(parent) ? parent : null);
  }, [commit, selected]);

  const moveBy = useCallback(
    (step: -1 | 1) => {
      if (!selected) return;
      const target =
        step < 0
          ? selected.previousElementSibling
          : (selected.nextElementSibling?.nextElementSibling ?? null);
      if (step < 0 && !target) return;
      if (step > 0 && !selected.nextElementSibling) return;
      commit(moveElement(selected, target));
    },
    [commit, selected],
  );

  const style = useCallback(
    (values: Record<string, string>, label: string, element = selected) => {
      if (element) commit(setStyle(element, values, label));
    },
    [commit, selected],
  );

  // Pointer and key handling inside the iframe. Its own scripts never run; these are Design's.
  useEffect(() => {
    if (!doc) return;
    const view = doc.defaultView!;
    let drag: Drag | null = null;

    const onMove = (event: PointerEvent) => {
      if (drag) {
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        if (drag.positioned) {
          drag.element.style.setProperty(
            "left",
            `${Math.round(drag.startLeft + dx)}px`,
          );
          drag.element.style.setProperty(
            "top",
            `${Math.round(drag.startTop + dy)}px`,
          );
          drag.element.style.setProperty("right", "auto");
          drag.element.style.setProperty("bottom", "auto");
          refresh();
        } else {
          drag.element.setAttribute("data-soroi-drag", "");
          drag.element.style.setProperty("opacity", "0.45");
          const target = dropTarget(drag.element, {
            x: event.clientX,
            y: event.clientY,
          });
          setDropLine(target?.line ?? null);
        }
        return;
      }
      const target = selectableFrom(event.target);
      setHovered((current) => (current === target ? current : target));
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = selectableFrom(event.target);
      if (!target || target.isContentEditable) return;
      // preventDefault below also keeps the focus where it is, so a text edit ends here.
      const active = doc.activeElement as HTMLElement | null;
      if (active?.isContentEditable) active.blur();
      event.preventDefault();
      setSelected(target);
      if (target.tagName === "BODY") return;
      const computed = view.getComputedStyle(target);
      const positioned =
        computed.position === "absolute" || computed.position === "fixed";
      drag = {
        element: target,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        positioned,
        startLeft: target.offsetLeft,
        startTop: target.offsetTop,
        before: captureStyle(target, [
          "left",
          "top",
          "right",
          "bottom",
          "opacity",
        ]),
      };
      target.setPointerCapture?.(event.pointerId);
    };

    const onUp = (event: PointerEvent) => {
      const current = drag;
      drag = null;
      if (!current?.moved) return;
      const element = current.element;
      if (current.positioned) {
        const after = captureStyle(element, ["left", "top", "right", "bottom"]);
        commit(styleChange(element, current.before, after, "Move"));
        return;
      }
      element.removeAttribute("data-soroi-drag");
      if (current.before.opacity)
        element.style.setProperty("opacity", current.before.opacity);
      else element.style.removeProperty("opacity");
      setDropLine(null);
      const target = dropTarget(element, {
        x: event.clientX,
        y: event.clientY,
      });
      const change = target ? moveElement(element, target.before) : null;
      if (change) commit(change);
      else refresh();
    };

    const onDouble = (event: MouseEvent) => {
      const target = selectableFrom(event.target);
      if (target) editText(target);
    };

    // Links and forms must not leave the page while someone tweaks it.
    const onClick = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).isContentEditable)
        event.preventDefault();
    };
    const onSubmit = (event: Event) => event.preventDefault();
    const onLeave = () => setHovered(null);

    doc.addEventListener("pointermove", onMove);
    doc.addEventListener("pointerdown", onDown);
    doc.addEventListener("pointerup", onUp);
    doc.addEventListener("pointercancel", onUp);
    doc.addEventListener("dblclick", onDouble);
    doc.addEventListener("click", onClick, true);
    doc.addEventListener("submit", onSubmit, true);
    doc.documentElement.addEventListener("pointerleave", onLeave);
    doc.addEventListener("scroll", refresh, true);
    const resize = new ResizeObserver(refresh);
    resize.observe(doc.documentElement);
    return () => {
      doc.removeEventListener("pointermove", onMove);
      doc.removeEventListener("pointerdown", onDown);
      doc.removeEventListener("pointerup", onUp);
      doc.removeEventListener("pointercancel", onUp);
      doc.removeEventListener("dblclick", onDouble);
      doc.removeEventListener("click", onClick, true);
      doc.removeEventListener("submit", onSubmit, true);
      doc.documentElement.removeEventListener("pointerleave", onLeave);
      doc.removeEventListener("scroll", refresh, true);
      resize.disconnect();
    };
  }, [doc, commit, editText, refresh]);

  // Shortcuts, from the page and from inside the iframe.
  useEffect(() => {
    if (!doc) return;
    const onKey = (event: KeyboardEvent) => {
      if (editing || isTyping(event.target)) return;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key;
      if (mod && key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (!selected) return;
      if (key === "Escape") {
        event.preventDefault();
        selectParent();
      } else if (key === "Delete" || key === "Backspace") {
        event.preventDefault();
        remove();
      } else if (key === "Enter") {
        event.preventDefault();
        editText(selected);
      } else if (
        event.altKey &&
        ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].includes(key)
      ) {
        event.preventDefault();
        moveBy(key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1);
      } else if (
        key.startsWith("Arrow") &&
        ["absolute", "fixed"].includes(
          doc.defaultView!.getComputedStyle(selected).position,
        )
      ) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx =
          key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0;
        const dy = key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0;
        style(
          {
            left: `${selected.offsetLeft + dx}px`,
            top: `${selected.offsetTop + dy}px`,
            right: "auto",
            bottom: "auto",
          },
          "Nudge",
        );
      }
    };
    window.addEventListener("keydown", onKey);
    doc.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      doc.removeEventListener("keydown", onKey);
    };
  }, [
    doc,
    editing,
    selected,
    undo,
    redo,
    selectParent,
    remove,
    editText,
    moveBy,
    style,
  ]);

  return {
    frameRef,
    doc,
    onLoad,
    selected,
    select: setSelected,
    hovered,
    editing,
    dropLine,
    history,
    commit,
    refresh,
    undo,
    redo,
    remove,
    moveBy,
    style,
    editText,
    snap,
  };
}

export type Tweak = ReturnType<typeof useTweak>;
