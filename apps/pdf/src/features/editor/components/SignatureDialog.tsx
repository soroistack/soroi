import type { PointerEvent } from "react";
import type { Signature } from "~/features/editor/editor-context";
import { useRef, useState } from "react";
import { Button, Modal, cn, inputClasses } from "@soroi/ui";
import {
  lastSignature,
  rememberSignature,
} from "~/features/editor/signature-store";

const INKS = ["#202124", "#1a3fb0"];
const TYPED_FONT = "Caveat, cursive";

// Cuts the empty edges off a canvas, so the signature box fits the ink.
function trimmed(canvas: HTMLCanvasElement): Signature | null {
  const context = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const pixels = context.getImageData(0, 0, width, height).data;
  let [top, left, right, bottom] = [height, width, -1, -1];
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      if (pixels[(y * width + x) * 4 + 3]! > 8) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
  if (right < 0) return null;
  const pad = 8;
  const [x, y] = [Math.max(left - pad, 0), Math.max(top - pad, 0)];
  const w = Math.min(right + pad, width) - x;
  const h = Math.min(bottom + pad, height) - y;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  out.getContext("2d")!.drawImage(canvas, x, y, w, h, 0, 0, w, h);
  return { png: out.toDataURL("image/png"), ratio: h / w };
}

function typedSignature(name: string, ink: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 300;
  const context = canvas.getContext("2d")!;
  context.fillStyle = ink;
  context.textBaseline = "middle";
  let size = 180;
  context.font = `${size}px ${TYPED_FONT}`;
  while (context.measureText(name).width > 1140 && size > 40) {
    size -= 10;
    context.font = `${size}px ${TYPED_FONT}`;
  }
  context.fillText(name, 30, 150);
  return trimmed(canvas);
}

// Draw a signature with the mouse or a finger, or type a name in a handwriting font.
export function SignatureDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (signature: Signature) => void;
}) {
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [ink, setInk] = useState(INKS[0]!);
  const [name, setName] = useState("");
  const [drawn, setDrawn] = useState(false);
  const pad = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);
  const previous = lastSignature();

  function point(event: PointerEvent<HTMLCanvasElement>): [number, number] {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = event.currentTarget.width / box.width;
    return [
      (event.clientX - box.left) * scale,
      (event.clientY - box.top) * scale,
    ];
  }

  function stroke(event: PointerEvent<HTMLCanvasElement>) {
    if (!last.current) return;
    const context = event.currentTarget.getContext("2d")!;
    const next = point(event);
    context.strokeStyle = ink;
    context.lineWidth = 5;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(...last.current);
    context.lineTo(...next);
    context.stroke();
    last.current = next;
    setDrawn(true);
  }

  function clear() {
    const canvas = pad.current!;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    setDrawn(false);
  }

  function use(signature: Signature | null) {
    if (!signature) return;
    rememberSignature(signature);
    onDone(signature);
  }

  const tab = (value: "draw" | "type", label: string) => (
    <button
      type="button"
      onClick={() => setMode(value)}
      aria-pressed={mode === value}
      className={cn(
        "rounded-chip cursor-pointer px-3 py-1.5 text-sm transition-colors",
        mode === value ? "bg-raised text-fg" : "text-fg-muted hover:text-fg",
      )}
    >
      {label}
    </button>
  );

  return (
    <Modal title="Your signature" onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-1">
          {tab("draw", "Draw")}
          {tab("type", "Type")}
        </div>
        <div className="flex gap-1.5" role="radiogroup" aria-label="Ink">
          {INKS.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={ink === value}
              aria-label={value === INKS[0] ? "Black ink" : "Blue ink"}
              onClick={() => setInk(value)}
              className={cn(
                "size-6 cursor-pointer rounded-full transition-transform",
                ink === value &&
                  "ring-accent ring-offset-surface ring-2 ring-offset-2",
              )}
              style={{ background: value }}
            />
          ))}
        </div>
      </div>
      {mode === "draw" ? (
        <div className="flex flex-col gap-2">
          <canvas
            ref={pad}
            width={1200}
            height={400}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              last.current = point(event);
            }}
            onPointerMove={stroke}
            onPointerUp={() => {
              last.current = null;
            }}
            aria-label="Draw your signature here"
            className="rounded-control aspect-3/1 w-full touch-none bg-white"
          />
          <div className="text-caption text-fg-subtle flex items-center justify-between">
            <span>Sign with the mouse, a trackpad or a finger.</span>
            <Button size="sm" variant="ghost" onClick={clear} disabled={!drawn}>
              Clear
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your name"
            aria-label="Your name"
            className={inputClasses}
          />
          <p
            className="rounded-control flex aspect-3/1 items-center justify-center overflow-hidden bg-white px-6 text-5xl"
            style={{ fontFamily: TYPED_FONT, color: ink }}
          >
            {name || " "}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {previous ? (
          <Button
            variant="ghost"
            className="mr-auto"
            onClick={() => onDone(previous)}
          >
            <img
              src={previous.png}
              alt=""
              className="h-6 max-w-24 bg-white object-contain"
            />
            Use the last one
          </Button>
        ) : null}
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={mode === "draw" ? !drawn : !name.trim()}
          onClick={() =>
            use(
              mode === "draw"
                ? trimmed(pad.current!)
                : typedSignature(name.trim(), ink),
            )
          }
        >
          Place on the page
        </Button>
      </div>
    </Modal>
  );
}
