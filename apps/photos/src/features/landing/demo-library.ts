import type { PlacedItem } from "~/platform/router-types";
import { groupByMonth } from "~/features/media/grouping";

// The photos of Mari Tamm. They come from the demo library of the seed, with its days and places.
const files = import.meta.glob<string>("./photos/*.webp", {
  eager: true,
  import: "default",
});

export type DemoPhoto = PlacedItem & { labels: string[]; description: string };

type Shape = "wide" | "tall" | "square" | "panorama";
const SIZES: Record<Shape, [number, number]> = {
  wide: [2400, 1600],
  tall: [1600, 2400],
  square: [2000, 2000],
  panorama: [2400, 1200],
};

function photo(
  name: string,
  takenAt: string,
  fileName: string,
  place: string,
  [latitude, longitude]: [number, number],
  description: string,
  labels: string,
  shape: Shape = "wide",
): DemoPhoto {
  const [width, height] = SIZES[shape];
  return {
    id: files[`./photos/${name}.webp`]!,
    kind: "photo",
    width,
    height,
    durationMs: null,
    takenAt,
    favorite: false,
    hasThumb: true,
    fileName,
    place,
    latitude,
    longitude,
    description,
    labels: labels.split(", "),
  };
}

const SAAREMAA = "Saaremaa, Estonia";
const LISBON = "Lisbon, Portugal";
const NORWAY = "Hardanger, Norway";
const TARTU = "Tartu, Estonia";
const TUSCANY = "Val d'Orcia, Italy";
const LONDON = "London, United Kingdom";
const BRUGES = "Bruges, Belgium";

// Newest first, like the timeline.
export const summer: DemoPhoto[] = [
  photo(
    "swing",
    "2025-07-14 21:38:11",
    "DSCF4071.JPG",
    SAAREMAA,
    [58.2341, 22.4703],
    "The swing at sunset",
    "swing, sea, sunset, summer",
  ),
  photo(
    "dogs",
    "2025-07-13 18:24:49",
    "DSCF4169.JPG",
    SAAREMAA,
    [58.2562, 22.5147],
    "The dachshunds found something in the grass",
    "dog, dachshund, grass",
  ),
  photo(
    "path",
    "2025-07-13 15:02:17",
    "DSCF4017.JPG",
    SAAREMAA,
    [58.2597, 22.5071],
    "The path to the cottage",
    "path, forest, trees",
    "tall",
  ),
  photo(
    "bicycle",
    "2025-07-13 09:51:23",
    "DSCF4203.JPG",
    SAAREMAA,
    [58.2466, 22.4632],
    "Cycling along the coast",
    "bicycle, sea, person",
  ),
  photo(
    "grass",
    "2025-07-12 19:33:18",
    "DSCF4018.JPG",
    SAAREMAA,
    [58.2619, 22.5012],
    "Tall grass by the cottage",
    "grass, meadow, summer",
  ),
  photo(
    "shore",
    "2025-07-12 18:47:56",
    "DSCF4176.JPG",
    SAAREMAA,
    [57.9123, 22.0587],
    "The shore before sunset",
    "sea, shore, lighthouse, evening",
  ),
  photo(
    "boat",
    "2025-07-12 14:20:04",
    "DSCF4124.JPG",
    SAAREMAA,
    [58.5681, 22.2913],
    "A red boat in the bay",
    "boat, sea, turquoise water",
    "square",
  ),
  photo(
    "tractor",
    "2025-07-12 11:06:25",
    "DSCF4085.JPG",
    SAAREMAA,
    [58.3728, 22.6694],
    "Hay making on the farm",
    "tractor, hay bales, field",
  ),
];

// The two photos Liis adds to the album. Both are from Sunday evening.
export const fromLiis: DemoPhoto[] = [
  photo(
    "bench",
    "2025-07-13 20:12:09",
    "20250713_201209.jpg",
    SAAREMAA,
    [58.2473, 22.4791],
    "Mum and dad on the promenade",
    "bench, couple, sea",
  ),
  photo(
    "beach",
    "2025-07-13 20:41:12",
    "20250713_204112.jpg",
    SAAREMAA,
    [58.2411, 22.4688],
    "Low tide on the west coast",
    "beach, rocks, sea, islands",
  ),
];

export const library: DemoPhoto[] = [
  photo(
    "lights",
    "2025-12-24 18:22:15",
    "IMG_3365.JPG",
    LONDON,
    [51.5133, -0.1389],
    "Christmas lights over a side street",
    "christmas lights, street, night, shops",
    "tall",
  ),
  photo(
    "bridge",
    "2025-12-23 20:14:02",
    "IMG_2854.JPG",
    LONDON,
    [51.5095, -0.0985],
    "St Paul's from the Millennium Bridge at night",
    "st paul's cathedral, bridge, river, night, city",
  ),
  ...summer,
  photo(
    "flowers",
    "2025-04-20 13:49:37",
    "IMG_2259.JPG",
    LISBON,
    [38.7803, -9.4989],
    "Flowers on the cliff top",
    "sea, flowers, coast",
  ),
  photo(
    "waves",
    "2025-04-19 17:23:59",
    "IMG_3253.JPG",
    LISBON,
    [38.7805, -9.5005],
    "Waves at Cabo da Roca",
    "waves, rocks, ocean",
  ),
  photo(
    "mist",
    "2025-04-19 16:18:34",
    "IMG_3078.JPG",
    LISBON,
    [38.7288, -9.4737],
    "Misty afternoon on the beach",
    "beach, people, mist",
  ),
  photo(
    "blossom",
    "2025-04-18 12:22:46",
    "IMG_2742.JPG",
    LISBON,
    [38.7126, -9.1602],
    "Blossoms in the park",
    "flowers, pink, sky",
    "tall",
  ),
  photo(
    "hiker",
    "2024-08-14 15:09:57",
    "DSCF4177.JPG",
    NORWAY,
    [60.1242, 6.7401],
    "Made it to the top",
    "hiker, mountains, backpack, hiking",
    "tall",
  ),
  photo(
    "snow",
    "2024-08-12 14:13:29",
    "DSCF4029.JPG",
    NORWAY,
    [60.0688, 6.8143],
    "Snow on the high peaks",
    "mountains, snow, peaks",
  ),
  photo(
    "waterfall",
    "2024-08-12 10:35:15",
    "DSCF4015.JPG",
    NORWAY,
    [60.1187, 6.7466],
    "Waterfall on the trail",
    "waterfall, rocks, hiking",
    "tall",
  ),
  photo(
    "road",
    "2024-08-11 16:31:11",
    "DSCF4191.JPG",
    NORWAY,
    [60.3181, 6.5529],
    "Mountain road",
    "road, mountains, road trip",
  ),
  photo(
    "valley",
    "2024-08-11 07:52:11",
    "DSCF4011.JPG",
    NORWAY,
    [60.2342, 6.6004],
    "Misty valley in the morning",
    "valley, river, mist",
  ),
  photo(
    "evening",
    "2024-05-12 21:02:05",
    "IMG_2455.JPG",
    TARTU,
    [58.3871, 26.7488],
    "Liis in the evening light",
    "person, field, sunset",
    "tall",
  ),
  photo(
    "sneakers",
    "2024-05-12 14:44:43",
    "IMG_2721.JPG",
    TARTU,
    [58.3822, 26.7314],
    "Picnic in the park",
    "sneakers, park, grass, picnic",
  ),
  photo(
    "cherry",
    "2024-05-11 12:37:22",
    "IMG_2574.JPG",
    TARTU,
    [58.3796, 26.7156],
    "Cherry blossom on Toome hill",
    "cherry blossom, flowers, spring",
    "square",
  ),
  photo(
    "cafe",
    "2023-12-23 13:27:43",
    "IMG_3141.JPG",
    BRUGES,
    [51.2081, 3.2263],
    "Waffles on a cafe terrace",
    "cafe, flowers, terrace",
  ),
  photo(
    "canal",
    "2023-12-23 11:16:44",
    "IMG_3148.JPG",
    BRUGES,
    [51.2052, 3.2297],
    "Canal in the old town",
    "canal, boats, houses, old town",
  ),
  photo(
    "sunset",
    "2023-10-08 18:42:50",
    "DSCF4110.JPG",
    TUSCANY,
    [43.0611, 11.6067],
    "Sunset over the fields",
    "sunset, trees, field",
    "panorama",
  ),
  photo(
    "thistles",
    "2023-10-06 15:21:58",
    "DSCF4118.JPG",
    TUSCANY,
    [43.0794, 11.6783],
    "Thistles above the valley",
    "hills, thistles, valley",
  ),
  photo(
    "grapes",
    "2023-10-06 10:28:15",
    "DSCF4075.JPG",
    TUSCANY,
    [43.0588, 11.4899],
    "Harvest time",
    "grapes, vineyard, harvest",
    "tall",
  ),
  photo(
    "cypress",
    "2023-10-05 14:39:56",
    "DSCF4116.JPG",
    TUSCANY,
    [43.0227, 11.5938],
    "Cypress road to the farm",
    "cypress trees, hills, farm",
  ),
];

export const summerDays = groupByMonth(summer).flatMap((month) => month.days);
export const libraryMonths = groupByMonth(library);
// The rail starts at that summer and goes back from there.
export const summerAndBefore = groupByMonth(
  library.filter((item) => item.takenAt < "2025-08"),
);

// The page is always read a little after these photos were taken.
export const DEMO_TODAY = "2026-12-23";
