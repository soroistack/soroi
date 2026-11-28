// The script-tag build: <script src=".../hibi.js" data-dsn="..."></script> calls init itself.
import * as Hibi from "./browser";

const script = document.currentScript as HTMLScriptElement | null;
const dsn = script?.dataset.dsn;
if (dsn) {
  Hibi.init({
    dsn,
    release: script?.dataset.release,
    environment: script?.dataset.environment,
  });
}
(window as unknown as { Hibi: typeof Hibi }).Hibi = Hibi;
