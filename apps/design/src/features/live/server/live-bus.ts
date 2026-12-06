import { EventEmitter } from "node:events";

// In-process fan-out of prototype versions to open pages. One server process only:
// several processes would need Postgres LISTEN/NOTIFY instead.
const bus = new EventEmitter();
bus.setMaxListeners(0);

export function publishVersion(prototypeId: string, version: number) {
  bus.emit(prototypeId, version);
}

export function subscribeVersions(
  prototypeId: string,
  listener: (version: number) => void,
) {
  bus.on(prototypeId, listener);
  return () => {
    bus.off(prototypeId, listener);
  };
}
