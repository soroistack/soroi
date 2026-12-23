// Turns what a person types into filters. "beach 2024 videos" = label or text "beach",
// taken in 2024, videos only. Everything else must appear in the text of the photo.
export type ParsedQuery = {
  words: string[];
  years: number[];
  months: number[];
  kind: "photo" | "video" | null;
  favorite: boolean;
};

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function monthOf(word: string) {
  if (word.length < 3) return null;
  const index = MONTHS.findIndex((month) => month.startsWith(word));
  return index === -1 ? null : index + 1;
}

export function parseQuery(text: string): ParsedQuery {
  const parsed: ParsedQuery = {
    words: [],
    years: [],
    months: [],
    kind: null,
    favorite: false,
  };
  for (const raw of text.toLowerCase().split(/[\s,]+/)) {
    const word = raw.trim();
    if (!word) continue;
    if (/^(19|20)\d{2}$/.test(word)) parsed.years.push(Number(word));
    else if (word === "video" || word === "videos") parsed.kind = "video";
    else if (word === "photo" || word === "photos") parsed.kind = "photo";
    else if (
      word === "favorite" ||
      word === "favorites" ||
      word === "favourite" ||
      word === "favourites"
    )
      parsed.favorite = true;
    else if (monthOf(word)) parsed.months.push(monthOf(word)!);
    else parsed.words.push(word);
  }
  return parsed;
}

export function isEmptyQuery(query: ParsedQuery) {
  return (
    query.words.length === 0 &&
    query.years.length === 0 &&
    query.months.length === 0 &&
    query.kind === null &&
    !query.favorite
  );
}
