import type { DemoLocale } from "~/features/landing/demo-project";

export const siteStyle = {
  "--sand": "light-dark(#f6f0e4, #22262a)",
  "--ink": "light-dark(#23312f, #ece6d8)",
  "--sea": "light-dark(#a9cdd0, #2f5359)",
  "--far": "light-dark(#7ba79c, #21403f)",
  "--hull": "light-dark(#b4532f, #d98258)",
  "--site-font": `"Iowan Old Style", "Palatino Linotype", Palatino, P052, Georgia, serif`,
};

const CSS = `
:root { color-scheme: light dark; ${Object.entries(siteStyle)
  .map((entry) => entry.join(": "))
  .join("; ")}; }
* { box-sizing: border-box; margin: 0; }
body { min-height: 100vh; display: flex; flex-direction: column; background: var(--sand); color: var(--ink);
  font: 1rem/1.5 var(--site-font); }
svg { display: block; width: 100%; flex: 1 0 9rem; }
main { display: grid; align-content: start; gap: 1.25rem; padding: 1.5rem 1.5rem 5rem; }
h1 { font-size: clamp(1.5rem, 6vw, 2.25rem); line-height: 1.15; font-weight: 400; letter-spacing: -0.01em; }
ul { list-style: none; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem 1.5rem; }
li { padding: 0.35rem 0; }
a { justify-self: start; padding: 0.6rem 1.25rem; border-radius: 0.25rem; background: var(--ink); color: var(--sand); text-decoration: none; }
small { font-size: 0.9375rem; opacity: 0.8; }
`;

export const BAY = `<svg viewBox="0 0 600 144" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<rect width="600" height="144" fill="var(--sea)"/>
<path d="M0 52Q60 34 130 46T290 44Q360 30 430 42T600 38V0H0Z" fill="var(--sand)"/>
<path d="M0 60Q80 40 160 50T320 48Q400 34 470 46T600 42V54Q480 58 380 54T150 60Q60 62 0 66Z" fill="var(--far)"/>
<path d="M336 96h92q-8 20-28 20h-38q-20 0-26-20Z" fill="var(--hull)"/>
<path d="M384 96V58" stroke="var(--ink)" stroke-width="3"/><path d="M388 60q26 14 30 32h-30Z" fill="var(--sand)"/>
<path d="M60 112q14-7 28 0t28 0M470 118q14-7 28 0t28 0M210 88q10-5 20 0t20 0" fill="none" stroke="var(--sand)" stroke-width="3" stroke-linecap="round" opacity=".7"/>
</svg>`;

const escape = (text = "") =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

// The front page of the boat rental, as its own document. The in-page editor finds the texts by itself.
export function siteDocument(
  locale: DemoLocale,
  text: (key: string) => string,
) {
  const show = (key: string) => escape(text(key));
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><title>Käsmu boats</title><style>${CSS}</style></head><body>${BAY}<main>
<h1>${show("home.title")}</h1>
<ul><li>${show("boats.rowing")}</li><li>${show("boats.kayak")}</li><li>${show("boats.canoe")}</li><li>${show("safety.vests")}</li><li>${show("safety.kids")}</li></ul>
<a href="#book">${show("booking.button")}</a>
<small>${show("booking.cancel")}</small>
</main></body></html>`;
}
