import { EventEmitter } from "node:events";

// What open board pages hear: a new board version, a cursor that moved, a person who left.
export type LiveEvent =
  | { type: "version"; version: number }
  | {
      type: "cursor";
      session: string;
      name: string;
      hue: number;
      x: number | null;
      y: number | null;
    }
  | { type: "leave"; session: string };

// In-process fan-out to open pages. One server process only: several processes would need
// Postgres LISTEN/NOTIFY instead.
const bus = new EventEmitter();
bus.setMaxListeners(0);

export function publish(prototypeId: string, event: LiveEvent) {
  bus.emit(prototypeId, event);
}

export function publishVersion(prototypeId: string, version: number) {
  publish(prototypeId, { type: "version", version });
}

export function subscribe(
  prototypeId: string,
  listener: (event: LiveEvent) => void,
) {
  bus.on(prototypeId, listener);
  return () => {
    bus.off(prototypeId, listener);
  };
}
