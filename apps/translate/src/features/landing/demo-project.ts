import type {
  HistoryRow,
  SheetRowData,
} from "~/features/translations/translation-types";
import type { Edit } from "~/features/translations/translations";

import { staleAfterSave } from "../../../overlay/sync-state";

export type DemoLocale = "en" | "et" | "fi";

export const LOCALES: { code: DemoLocale; name: string }[] = [
  { code: "en", name: "English" },
  { code: "et", name: "Estonian" },
  { code: "fi", name: "Finnish" },
];

// The site of the Tamm family's boat rental. Every demo on the page uses its texts.
export const demoProject = {
  slug: "kasmu-boats",
  name: "Käsmu boats",
  sourceLocale: "en",
};

export interface DemoKey {
  key: string;
  values: Record<string, string>;
  stale: Record<string, string[]>;
  history: HistoryRow[];
}

let revisions = 0;
export function change(
  number: number,
  authorName: string,
  createdAt: string,
  message: string,
  source: HistoryRow["source"],
  texts: Pick<HistoryRow, "locale" | "kind" | "before" | "after">[],
): HistoryRow[] {
  return texts.map((text) => ({
    ...text,
    id: `revision-${(revisions += 1)}`,
    createdAt: new Date(createdAt),
    changeNumber: number,
    message,
    source,
    authorName,
    authorEmail: null,
    draftGroup: null,
    branch: null,
    mergedBranch: null,
    tokenName: null,
  }));
}

const edited = (locale: DemoLocale, before: string, after: string) => ({
  locale,
  kind: "value" as const,
  before,
  after,
});

// The rule that changes at the top of the page, around its number of hours.
export const cancelParts: Record<DemoLocale, [string, string]> = {
  en: ["Free cancellation up to ", " hours before"],
  et: ["Tasuta tühistamine kuni ", " tundi enne"],
  fi: ["Peruuta maksutta ", " tuntia ennen"],
};
const cancel = (locale: DemoLocale, hours: number) =>
  cancelParts[locale].join(String(hours));

export const englishChange = change(
  31,
  "Liis Tamm",
  "2026-12-18T12:02:00Z",
  "One day is too short to rent the boat again",
  "web",
  [edited("en", cancel("en", 24), cancel("en", 48))],
);

export const othersChange = change(
  32,
  "Mari Tamm",
  "2026-12-21T07:40:00Z",
  "Estonian and Finnish say 48 too",
  "web",
  [
    edited("et", cancel("et", 24), cancel("et", 48)),
    edited("fi", cancel("fi", 24), cancel("fi", 48)),
  ],
);

const CHILDREN = "Children under 12 ride free";
const KIDS = "Kids under 12 ride free";

const texts: Record<string, Record<DemoLocale, string>> = {
  "boats.kayak": {
    en: "Kayak for two",
    et: "Kajak kahele",
    fi: "Kajakki kahdelle",
  },
  "boats.rowing": { en: "Rowing boat", et: "Aerupaat", fi: "Soutuvene" },
  "booking.button": {
    en: "Book a boat",
    et: "Broneeri paat",
    fi: "Varaa vene",
  },
  "booking.cancel": {
    en: cancel("en", 48),
    et: cancel("et", 48),
    fi: cancel("fi", 48),
  },
  "home.title": {
    en: "The bay is best from a boat",
    et: "Laht on kõige ilusam paadist",
    fi: "Lahti on kauneimmillaan veneestä",
  },
  "safety.kids": {
    en: KIDS,
    et: "Alla 12-aastased sõidavad tasuta",
    fi: "Alle 12-vuotiaat pääsevät kyytiin ilmaiseksi",
  },
  "safety.vests": {
    en: "Life jackets are included",
    et: "Päästevestid on hinna sees",
    fi: "Pelastusliivit kuuluvat hintaan",
  },
};

export const demoKeys: DemoKey[] = Object.entries(texts).map(
  ([key, values]) => ({ key, values, stale: {}, history: [] }),
);

const kids = demoKeys.find((row) => row.key === "safety.kids");
if (kids) {
  kids.stale = { et: ["en"], fi: ["en"] };
  kids.history = change(
    33,
    "Jaan Tamm",
    "2026-12-22T15:18:00Z",
    "Friendlier word, the rule is the same",
    "web",
    [edited("en", CHILDREN, KIDS)],
  );
}

// The language files of the site before the last three changes.
export const oldFiles: Record<
  string,
  Record<string, string>
> = Object.fromEntries(
  LOCALES.map(({ code }) => [
    code,
    {
      ...Object.fromEntries(
        Object.entries(texts).map(([key, values]) => [key, values[code]]),
      ),
      "booking.cancel": cancel(code, 24),
      ...(code === "en" ? { "safety.kids": CHILDREN } : {}),
    },
  ]),
);

export function toSheetRow({ key, values, stale }: DemoKey): SheetRowData {
  return {
    id: key,
    key,
    description: "",
    updatedAt: new Date(0),
    isNew: false,
    stale,
    cells: Object.fromEntries(
      Object.entries(values).map(([locale, value]) => [
        locale,
        { value, changed: false, mainValue: value },
      ]),
    ),
  };
}

// What a save does to one key, with the same rules as the server.
export function saveKey(
  row: DemoKey,
  edits: Edit[],
  number: number,
  message: string,
  source: HistoryRow["source"],
): DemoKey {
  const saved: Record<string, string> = {};
  const lines: Parameters<typeof change>[5] = [];
  const confirmed: string[] = [];
  for (const edit of edits) {
    if (edit.type === "confirm") {
      confirmed.push(edit.locale);
      lines.push({
        locale: edit.locale,
        kind: "confirmed",
        before: null,
        after: row.values[edit.locale] ?? null,
      });
    }
    if (edit.type === "set") {
      saved[edit.locale] = edit.value ?? "";
      lines.push({
        locale: edit.locale,
        kind: "value",
        before: row.values[edit.locale] || null,
        after: edit.value || null,
      });
    }
  }
  const stale = staleAfterSave(row, saved);
  for (const locale of confirmed) delete stale[locale];
  return {
    key: row.key,
    values: { ...row.values, ...saved },
    stale,
    history: [
      ...change(
        number,
        "You",
        new Date().toISOString(),
        message || `Changed ${row.key}`,
        source,
        lines,
      ),
      ...row.history,
    ],
  };
}
