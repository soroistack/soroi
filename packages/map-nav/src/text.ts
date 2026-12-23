import type { Maneuver, ManeuverType } from "./route";

export type Lang = "et" | "en";

const VERBS: Record<Lang, Record<ManeuverType, string>> = {
  et: {
    depart: "Alusta sõitu",
    continue: "Jätka otse",
    "slight-left": "Hoia vasakule",
    left: "Pööra vasakule",
    "sharp-left": "Pööra järsult vasakule",
    "slight-right": "Hoia paremale",
    right: "Pööra paremale",
    "sharp-right": "Pööra järsult paremale",
    "keep-left": "Hoia vasakpoolsesse ritta",
    "keep-right": "Hoia parempoolsesse ritta",
    uturn: "Pööra tagasi",
    roundabout: "Ringristmikul",
    arrive: "Oled kohal",
  },
  en: {
    depart: "Head out",
    continue: "Continue straight",
    "slight-left": "Bear left",
    left: "Turn left",
    "sharp-left": "Turn sharp left",
    "slight-right": "Bear right",
    right: "Turn right",
    "sharp-right": "Turn sharp right",
    "keep-left": "Keep left",
    "keep-right": "Keep right",
    uturn: "Make a U-turn",
    roundabout: "At the roundabout",
    arrive: "You have arrived",
  },
};

function exitText(exit: number, lang: Lang) {
  return lang === "et" ? `võta ${exit}. väljasõit` : `take exit ${exit}`;
}

/**
 * The text of a maneuver, like "Pööra paremale · Pärnu mnt".
 * Estonian street names stay in the nominative case, so the street follows a separator
 * and is never inflected.
 */
export function maneuverText(m: Maneuver, lang: Lang): string {
  const verb = VERBS[lang][m.type];
  const action =
    m.type === "roundabout" && m.exit
      ? `${verb} ${exitText(m.exit, lang)}`
      : verb;
  if (m.type === "arrive" || !m.street) return action;
  return `${action} · ${m.street}`;
}

/** A distance for people: "80 m", "450 m", "1,2 km" (Estonian) or "1.2 km". */
export function formatDistance(metres: number, lang: Lang): string {
  if (metres < 1000) {
    const step = metres < 100 ? 10 : 50;
    return `${Math.max(step, Math.round(metres / step) * step)} m`;
  }
  const km =
    metres < 10_000
      ? (metres / 1000).toFixed(1)
      : String(Math.round(metres / 1000));
  return `${lang === "et" ? km.replace(".", ",") : km} km`;
}

export function formatDuration(seconds: number, lang: Lang): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const h = lang === "et" ? "t" : "h";
  return rest ? `${hours} ${h} ${rest} min` : `${hours} ${h}`;
}

/** The spoken form: "300 meetri pärast pööra paremale, Pärnu mnt". */
export function spokenText(
  m: Maneuver,
  metres: number | null,
  lang: Lang,
): string {
  const text = maneuverText(m, lang).replace(" · ", ", ");
  if (metres === null) return text;
  const rounded = roundForVoice(metres);
  const lead =
    lang === "et"
      ? rounded >= 1000
        ? `${String(rounded / 1000).replace(".", ",")} kilomeetri pärast`
        : `${rounded} meetri pärast`
      : rounded >= 1000
        ? `In ${rounded / 1000} kilometres`
        : `In ${rounded} metres`;
  return `${lead}${lang === "et" ? "" : ","} ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

function roundForVoice(metres: number) {
  if (metres >= 1000) return Math.round(metres / 500) * 500;
  if (metres >= 200) return Math.round(metres / 100) * 100;
  return Math.max(50, Math.round(metres / 50) * 50);
}

export function cameraText(kmh: number | null, lang: Lang): string {
  if (lang === "et")
    return kmh ? `Kiiruskaamera, piirkiirus ${kmh}` : "Kiiruskaamera";
  return kmh ? `Speed camera, limit ${kmh}` : "Speed camera";
}

export function rerouteText(lang: Lang): string {
  return lang === "et" ? "Arvutan uue teekonna" : "Finding a new route";
}
