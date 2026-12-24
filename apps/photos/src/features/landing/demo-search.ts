import { library } from "~/features/landing/demo-library";
import { isEmptyQuery, parseQuery } from "~/features/search/query";

// The search of the app, over the demo photos.
export function searchDemo(text: string) {
  const query = parseQuery(text);
  if (isEmptyQuery(query)) return [];
  return library.filter((photo) => {
    const about = [
      photo.fileName,
      photo.description,
      photo.place,
      ...photo.labels,
    ]
      .join(" ")
      .toLowerCase();
    return (
      query.words.every((word) => about.includes(word)) &&
      (query.years.length === 0 ||
        query.years.includes(Number(photo.takenAt.slice(0, 4)))) &&
      (query.months.length === 0 ||
        query.months.includes(Number(photo.takenAt.slice(5, 7)))) &&
      query.kind !== "video" &&
      !query.favorite
    );
  });
}
