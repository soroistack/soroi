// Inside the shadow root: the app's CSS cannot reach it, and it cannot reach the app.
export const SHADOW_CSS = `
:host { all: initial; color-scheme: dark; }
* { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
.bar {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
  display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 12px;
  background: #0a1120; color: #e7f0f5; border: 1px solid rgba(156,173,189,.25); border-radius: 12px;
  box-shadow: 0 12px 32px -8px rgba(0,0,0,.5); font-size: 13px; line-height: 1.4;
}
.brand { display: flex; align-items: center; gap: 8px; font-weight: 600; }
.brand i { width: 8px; height: 8px; border-radius: 50%; background: #85d8f5; }
.muted { color: #9cadbd; }
.subtle { color: #687686; }
button {
  font: inherit; cursor: pointer; border-radius: 8px; height: 30px; padding: 0 12px;
  border: 1px solid rgba(156,173,189,.3); background: rgba(156,173,189,.08); color: #e7f0f5;
}
button:hover { border-color: rgba(133,216,245,.6); }
button.primary { background: #85d8f5; color: #0a1a24; border-color: transparent; font-weight: 600; }
button.branch { background: rgba(251,99,194,.14); color: #fb63c2; border-color: rgba(251,99,194,.4); }
button.ghost { background: transparent; border-color: transparent; color: #9cadbd; }
button.icon { width: 30px; padding: 0; }
button:disabled { opacity: .5; cursor: wait; }
button:focus-visible, textarea:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid #85d8f5; outline-offset: 1px; }
.card {
  position: fixed; z-index: 2147483647; width: 360px; max-width: calc(100vw - 24px);
  display: flex; flex-direction: column; gap: 10px; padding: 14px;
  background: #0a1120; color: #e7f0f5; border: 1px solid rgba(156,173,189,.25); border-radius: 14px;
  box-shadow: 0 16px 40px -8px rgba(0,0,0,.55); font-size: 13px; line-height: 1.45;
  max-height: calc(100vh - 24px); overflow-y: auto;
}
.fields { display: flex; flex-direction: column; gap: 10px; }
.lang { display: flex; align-items: center; gap: 6px; }
.lang b { font-family: ui-monospace, monospace; font-weight: 400; color: #687686; text-transform: uppercase; }
.stale {
  margin-left: auto; padding: 1px 7px; border-radius: 6px; font-size: 11px;
  color: #fcd38d; background: rgba(252,211,141,.1); border: 1px solid rgba(252,211,141,.3);
}
.row { display: flex; align-items: center; gap: 8px; }
.key { font-family: ui-monospace, "JetBrains Mono", monospace; font-size: 12px; color: #9cadbd; overflow-wrap: anywhere; }
.spacer { flex: 1; }
a { color: #85d8f5; text-decoration: none; font-size: 12px; }
a:hover { text-decoration: underline; }
label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #9cadbd; }
textarea, input, select {
  font: inherit; font-size: 14px; color: #e7f0f5; background: rgba(156,173,189,.08);
  border: 1px solid rgba(156,173,189,.3); border-radius: 8px; padding: 8px 10px; width: 100%;
}
textarea { min-height: 64px; resize: vertical; }
select { cursor: pointer; }
option { background: #0a1120; color: #e7f0f5; }
kbd { font-family: ui-monospace, monospace; font-size: 11px; color: #9cadbd; padding: 1px 5px; border: 1px solid rgba(156,173,189,.3); border-radius: 5px; }
.check { flex-direction: row; align-items: center; gap: 8px; color: #e7f0f5; font-size: 13px; }
.check input { width: auto; }
.error { color: #ff7a73; font-size: 12px; margin: 0; }
.error:empty { display: none; }
p { margin: 0; }
.note { color: #75df8f; }
.toggle { display: flex; align-items: center; gap: 8px; padding: 0 10px; }
.toggle .switch {
  position: relative; width: 24px; height: 14px; border-radius: 7px; background: rgba(156,173,189,.35);
  transition: background-color .15s ease-out;
}
.toggle .switch::after {
  content: ""; position: absolute; top: 2px; left: 2px; width: 10px; height: 10px; border-radius: 50%;
  background: #e7f0f5; transition: transform .15s ease-out;
}
.toggle[aria-pressed="true"] .switch { background: #85d8f5; }
.toggle[aria-pressed="true"] .switch::after { transform: translateX(10px); background: #0a1a24; }
.toggle .count { font-family: ui-monospace, monospace; font-size: 12px; color: #687686; }
.bar.compact { padding: 0; gap: 0; border-radius: 50%; }
.dot { width: 34px; height: 34px; padding: 0; border: 0; border-radius: 50%; background: transparent; display: grid; place-items: center; }
.dot i { width: 10px; height: 10px; border-radius: 50%; background: #85d8f5; }
.cursors { position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; overflow: hidden; }
.cursor { position: absolute; top: 0; left: 0; display: flex; align-items: flex-start; transition: transform .3s linear; will-change: transform; }
.cursor span {
  margin: 14px 0 0 -4px; padding: 2px 7px; border-radius: 6px; white-space: nowrap;
  color: #0a1a24; font-size: 11px; font-weight: 600; line-height: 1.4;
}
.people { display: flex; }
.person {
  display: grid; place-items: center; width: 22px; height: 22px; margin-left: -4px; border-radius: 50%;
  border: 2px solid #0a1120; color: #0a1a24; font-size: 9px; font-weight: 700;
}
.people .person:first-child { margin-left: 0; }
.guide {
  position: fixed; right: 16px; bottom: 64px; z-index: 2147483647; width: 340px; max-width: calc(100vw - 32px);
  display: flex; flex-direction: column; gap: 8px; padding: 12px;
  background: #0a1120; color: #e7f0f5; border: 1px solid rgba(251,99,194,.45); border-radius: 12px;
  box-shadow: 0 12px 32px -8px rgba(0,0,0,.5); font-size: 13px; line-height: 1.45;
}
.guide[hidden] { display: none; }
.guide .title { flex: 1; min-width: 0; }
.guide button { white-space: nowrap; }
.steps { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border-radius: 8px; background: rgba(156,173,189,.08); }
.steps p { white-space: pre-wrap; }
.notice { color: #fcd38d; font-size: 12px; background: rgba(252,211,141,.08); border: 1px solid rgba(252,211,141,.25); border-radius: 8px; padding: 6px 9px; }
.notice:empty { display: none; }
`;

// In the page itself. Texts get a soft tint through ::highlight(), which never moves the layout.
// Placeholders and browsers without the Highlight API get a light ring or underline instead.
export const PAGE_CSS = `
html.copydeck-editing [data-copydeck-text] { cursor: text !important; }
::highlight(copydeck-all) { background-color: rgba(133,216,245,.28); }
::highlight(copydeck-hover) { background-color: rgba(133,216,245,.5); }
::highlight(copydeck-open) { background-color: rgba(251,99,194,.32); }
html.copydeck-editing [data-copydeck-text][placeholder]:hover,
html.copydeck-show [data-copydeck-text][placeholder] {
  box-shadow: 0 0 0 2px rgba(133,216,245,.55) !important;
}
html.copydeck-editing [data-copydeck-text][placeholder][data-copydeck-open] {
  box-shadow: 0 0 0 2px rgba(251,99,194,.7) !important;
}
html.copydeck-no-highlight-api.copydeck-editing [data-copydeck-text]:not([placeholder]):hover,
html.copydeck-no-highlight-api.copydeck-show [data-copydeck-text]:not([placeholder]) {
  text-decoration: underline dotted rgba(60,150,190,.9) !important;
  text-decoration-thickness: 2px !important; text-underline-offset: 3px !important;
}
html.copydeck-no-highlight-api [data-copydeck-text][data-copydeck-open]:not([placeholder]) {
  text-decoration: underline solid #fb63c2 !important;
  text-decoration-thickness: 2px !important; text-underline-offset: 3px !important;
}
`;
