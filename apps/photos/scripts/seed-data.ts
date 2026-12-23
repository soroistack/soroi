// Demo library. The pictures come from Lorem Picsum (Unsplash photos, free to use) by their id.
// Labels and places describe what is really in each picture, so search and the map show sensible results.

export type When =
  | { day: string }
  | { daysAgo: number }
  | { yearsAgo: number; plusDays?: number };

export type Trip = {
  key: string;
  owner: "mari" | "jaan" | "liis";
  when: When[];
  place: string;
  at: [number, number];
  camera: string;
};

export const trips: Trip[] = [
  {
    key: "home",
    owner: "mari",
    when: [
      { daysAgo: 0 },
      { daysAgo: 1 },
      { daysAgo: 3 },
      { daysAgo: 6 },
      { daysAgo: 12 },
    ],
    place: "Tallinn, Estonia",
    at: [59.437, 24.7536],
    camera: "Apple iPhone 15 Pro",
  },
  {
    key: "london",
    owner: "mari",
    when: [{ yearsAgo: 1 }, { yearsAgo: 1, plusDays: 1 }],
    place: "London, United Kingdom",
    at: [51.5081, -0.0983],
    camera: "Apple iPhone 15 Pro",
  },
  {
    key: "scotland",
    owner: "mari",
    when: [{ yearsAgo: 2 }, { yearsAgo: 2, plusDays: 2 }],
    place: "Glencoe, Scotland",
    at: [56.6826, -5.1023],
    camera: "FUJIFILM X100V",
  },
  {
    key: "bruges",
    owner: "mari",
    when: [{ yearsAgo: 3 }],
    place: "Bruges, Belgium",
    at: [51.2093, 3.2247],
    camera: "Apple iPhone 13",
  },
  {
    key: "saaremaa",
    owner: "mari",
    when: [
      { day: "2025-07-12" },
      { day: "2025-07-13" },
      { day: "2025-07-14" },
      { day: "2025-07-16" },
    ],
    place: "Saaremaa, Estonia",
    at: [58.2528, 22.4869],
    camera: "FUJIFILM X100V",
  },
  {
    key: "lisbon",
    owner: "mari",
    when: [{ day: "2025-04-18" }, { day: "2025-04-19" }, { day: "2025-04-20" }],
    place: "Lisbon, Portugal",
    at: [38.7223, -9.1393],
    camera: "Apple iPhone 15 Pro",
  },
  {
    key: "concert",
    owner: "mari",
    when: [{ day: "2025-03-14" }],
    place: "Saku Suurhall, Tallinn",
    at: [59.4265, 24.6513],
    camera: "Apple iPhone 15 Pro",
  },
  {
    key: "norway",
    owner: "mari",
    when: [
      { day: "2024-08-10" },
      { day: "2024-08-11" },
      { day: "2024-08-12" },
      { day: "2024-08-14" },
    ],
    place: "Hardanger, Norway",
    at: [60.1246, 6.7395],
    camera: "FUJIFILM X100V",
  },
  {
    key: "tartu",
    owner: "mari",
    when: [{ day: "2024-05-11" }, { day: "2024-05-12" }],
    place: "Tartu, Estonia",
    at: [58.378, 26.729],
    camera: "Apple iPhone 13",
  },
  {
    key: "egypt",
    owner: "mari",
    when: [{ day: "2024-02-20" }, { day: "2024-02-22" }],
    place: "Luxor, Egypt",
    at: [25.6872, 32.6396],
    camera: "Apple iPhone 13",
  },
  {
    key: "tuscany",
    owner: "mari",
    when: [{ day: "2023-10-05" }, { day: "2023-10-06" }, { day: "2023-10-08" }],
    place: "Val d'Orcia, Italy",
    at: [43.0757, 11.6767],
    camera: "FUJIFILM X100V",
  },
  {
    key: "loire",
    owner: "mari",
    when: [{ day: "2023-10-10" }],
    place: "Chambord, France",
    at: [47.6161, 1.517],
    camera: "FUJIFILM X100V",
  },
  {
    key: "everyday",
    owner: "mari",
    when: [
      { day: "2026-09-21" },
      { day: "2026-06-02" },
      { day: "2026-03-08" },
      { day: "2025-11-15" },
      { day: "2025-09-27" },
      { day: "2024-11-03" },
      { day: "2024-06-22" },
    ],
    place: "Tallinn, Estonia",
    at: [59.437, 24.7536],
    camera: "Apple iPhone 15 Pro",
  },
  {
    key: "office",
    owner: "jaan",
    when: [{ daysAgo: 4 }, { daysAgo: 18 }, { day: "2026-10-02" }],
    place: "Acme office, Tallinn",
    at: [59.4372, 24.7453],
    camera: "Google Pixel 8",
  },
  {
    key: "liis",
    owner: "liis",
    when: [{ day: "2026-08-03" }, { day: "2026-08-04" }],
    place: "Pärnu, Estonia",
    at: [58.3859, 24.4971],
    camera: "Samsung Galaxy S24",
  },
];

// [picsum id, trip, labels, description, shape]. Empty labels and description: for an agent to label.
export type Shot = [
  number,
  string,
  string[],
  string,
  ("wide" | "tall" | "square")?,
];

export const shots: Shot[] = [
  [63, "home", [], ""],
  [171, "home", [], ""],
  [42, "home", [], "", "tall"],
  [167, "home", [], ""],
  [161, "home", [], ""],
  [30, "home", [], "", "square"],
  [178, "home", [], "", "tall"],
  [175, "home", [], ""],
  [2, "home", ["laptop", "coffee", "desk", "work"], "Morning work with coffee"],
  [180, "home", ["laptop", "notebook", "desk", "work"], "Planning the week"],

  [
    122,
    "london",
    ["st paul's cathedral", "bridge", "river", "night", "city"],
    "St Paul's from the Millennium Bridge at night",
  ],
  [
    195,
    "london",
    ["christmas lights", "street", "night", "shops"],
    "Christmas lights over a side street",
    "tall",
  ],
  [
    192,
    "london",
    ["cafe", "people", "windows", "black and white"],
    "Lunch in a big glass cafe",
  ],
  [193, "london", ["college", "lawn", "architecture"], "Day trip to Cambridge"],
  [
    188,
    "london",
    ["rooftops", "city", "winter"],
    "Rooftops from the hotel window",
  ],

  [
    166,
    "scotland",
    ["mountains", "valley", "rock", "hiking"],
    "The valley below the pass",
  ],
  [168, "scotland", ["stones", "field", "grass"], "Old stones in a field"],
  [
    187,
    "scotland",
    ["frost", "field", "morning"],
    "Frost on the fields at sunrise",
  ],
  [
    200,
    "scotland",
    ["highland cow", "cow", "animal", "beach"],
    "A highland cow on the shore",
    "tall",
  ],
  [198, "scotland", ["hill", "sky", "hiking"], "Last hill of the day"],

  [
    164,
    "bruges",
    ["canal", "boats", "houses", "old town"],
    "Canal in the old town",
  ],
  [
    78,
    "bruges",
    ["door", "old building", "architecture"],
    "A carved wooden door",
    "tall",
  ],
  [163, "bruges", ["cafe", "flowers", "terrace"], "Waffles on a cafe terrace"],
  [
    57,
    "bruges",
    ["street", "buildings", "city"],
    "Early morning street",
    "tall",
  ],

  [
    12,
    "saaremaa",
    ["beach", "rocks", "sea", "islands"],
    "Low tide on the west coast",
  ],
  [
    13,
    "saaremaa",
    ["beach", "pebbles", "sea", "forest"],
    "Pebble beach near the forest",
  ],
  [14, "saaremaa", ["sea", "rocks", "shore"], "Rocky shore"],
  [16, "saaremaa", ["sea", "rocks", "coast"], "Sea and rocks in the evening"],
  [
    17,
    "saaremaa",
    ["path", "forest", "trees"],
    "The path to the cottage",
    "tall",
  ],
  [18, "saaremaa", ["grass", "meadow", "summer"], "Tall grass by the cottage"],
  [71, "saaremaa", ["swing", "sea", "sunset", "summer"], "The swing at sunset"],
  [77, "saaremaa", ["pier", "sea", "gazebo"], "Pier at the harbour", "tall"],
  [
    107,
    "saaremaa",
    ["wheat", "field", "summer"],
    "Wheat field on the way to the ferry",
  ],
  [112, "saaremaa", ["rye", "field", "forest"], "Rye field"],
  [
    176,
    "saaremaa",
    ["sea", "shore", "lighthouse", "evening"],
    "The shore before sunset",
  ],
  [
    199,
    "saaremaa",
    ["beach", "steps", "sea"],
    "Steps down to the beach",
    "wide",
  ],
  [85, "saaremaa", ["tractor", "hay bales", "field"], "Hay making on the farm"],
  [93, "saaremaa", ["bog", "trees", "nature trail"], "Bog trail"],
  [203, "saaremaa", ["bicycle", "sea", "person"], "Cycling along the coast"],
  [
    124,
    "saaremaa",
    ["boat", "sea", "turquoise water"],
    "A red boat in the bay",
    "square",
  ],
  [
    169,
    "saaremaa",
    ["dog", "dachshund", "grass"],
    "The dachshunds found something in the grass",
  ],
  [
    152,
    "saaremaa",
    ["flowers", "petunias", "purple"],
    "Petunias on the porch",
    "square",
  ],

  [
    155,
    "lisbon",
    ["railway", "coast", "beach", "cliffs"],
    "The train line to Cascais",
  ],
  [179, "lisbon", ["waves", "rocks", "ocean"], "Waves at Cabo da Roca"],
  [106, "lisbon", ["flowers", "pink", "sky"], "Blossoms in the park", "tall"],
  [108, "lisbon", ["palm trees", "beach"], "Palms by the beach"],
  [154, "lisbon", ["beach", "people", "mist"], "Misty afternoon on the beach"],
  [44, "lisbon", ["coast", "beach", "fog"], "Fog over the coast"],
  [74, "lisbon", ["river", "boat", "city"], "A boat on the river"],
  [134, "lisbon", ["bridge", "arches", "steel"], "Under the bridge", "square"],
  [37, "lisbon", ["sea", "flowers", "coast"], "Flowers on the cliff top"],

  [117, "concert", ["concert", "music", "stage", "crowd"], "The show starts"],
  [
    158,
    "concert",
    ["concert", "lights", "crowd", "music"],
    "Lights during the last song",
  ],

  [10, "norway", ["fjord", "forest", "mountains"], "First look at the fjord"],
  [11, "norway", ["valley", "river", "mist"], "Misty valley in the morning"],
  [
    15,
    "norway",
    ["waterfall", "rocks", "hiking"],
    "Waterfall on the trail",
    "tall",
  ],
  [28, "norway", ["river", "forest", "rocks"], "River below the trail"],
  [29, "norway", ["mountains", "snow", "peaks"], "Snow on the high peaks"],
  [66, "norway", ["mountain", "valley", "clouds"], "Clouds over the valley"],
  [67, "norway", ["hills", "forest", "black and white"], "Hills and forest"],
  [79, "norway", ["mountains", "black and white"], "Ridge line", "wide"],
  [
    121,
    "norway",
    ["valley", "mountains", "black and white"],
    "The gorge",
    "tall",
  ],
  [
    177,
    "norway",
    ["hiker", "mountains", "backpack", "hiking"],
    "Made it to the top",
    "tall",
  ],
  [191, "norway", ["road", "mountains", "road trip"], "Mountain road"],
  [81, "norway", ["forest", "path", "trees"], "Forest tunnel"],
  [83, "norway", ["forest", "dusk", "trees"], "Dusk by the forest"],
  [190, "norway", ["forest", "path"], "Path through the pines", "tall"],
  [136, "norway", ["rocks", "cliffs", "forest"], "Rock towers"],

  [
    82,
    "tartu",
    ["cherry blossom", "flowers", "spring"],
    "Cherry blossom on Toome hill",
    "square",
  ],
  [
    25,
    "tartu",
    ["branches", "spring", "sun"],
    "Spring sun through the branches",
  ],
  [109, "tartu", ["meadow", "sun", "grass"], "Sunny meadow by the river"],
  [
    65,
    "tartu",
    ["person", "field", "sunset"],
    "Liis in the evening light",
    "tall",
  ],
  [64, "tartu", ["person", "flowers", "sunglasses"], "Wild flowers"],
  [103, "tartu", ["sneakers", "park", "grass", "picnic"], "Picnic in the park"],
  [98, "tartu", ["grass", "field"], "Grass seeds"],

  [
    174,
    "egypt",
    ["hot air balloon", "palm trees"],
    "Balloon over the palm groves",
  ],
  [184, "egypt", ["desert", "dunes", "night"], "Dunes after sunset"],
  [185, "egypt", ["desert", "sand"], "Endless sand", "wide"],
  [
    196,
    "egypt",
    ["desert", "dunes", "footprints", "car"],
    "Jeep tracks in the dunes",
  ],
  [173, "egypt", ["sunrise", "city", "person"], "Sunrise over the town"],

  [
    116,
    "tuscany",
    ["cypress trees", "hills", "farm"],
    "Cypress road to the farm",
  ],
  [
    118,
    "tuscany",
    ["hills", "thistles", "valley"],
    "Thistles above the valley",
  ],
  [75, "tuscany", ["grapes", "vineyard", "harvest"], "Harvest time", "tall"],
  [
    110,
    "tuscany",
    ["sunset", "trees", "field"],
    "Sunset over the fields",
    "wide",
  ],
  [170, "tuscany", ["hills", "trees", "sepia"], "Rolling hills"],
  [141, "tuscany", ["hills", "sky"], "Bare hills before rain"],

  [
    142,
    "loire",
    ["castle", "chateau", "garden", "clouds"],
    "Château de Chambord",
  ],

  [
    133,
    "everyday",
    ["cars", "classic cars", "garage"],
    "Two old Jaguars at the car show",
  ],
  [111, "everyday", ["car", "vintage car", "street"], "Vintage car"],
  [183, "everyday", ["van", "volkswagen", "parking"], "Someone's camper van"],
  [76, "everyday", ["bicycle", "shed", "wood"], "The bike at the summer house"],
  [40, "everyday", ["cat", "animal", "close-up"], "Miisu's nose", "square"],
  [145, "everyday", ["guitar", "music"], "New strings"],
  [39, "everyday", ["record player", "vinyl", "music"], "Sunday records"],
  [96, "everyday", ["gamepad", "games"], "Game night"],
  [70, "everyday", ["fog", "trees", "road"], "Foggy avenue"],
  [186, "everyday", ["mist", "forest", "road"], "Misty morning drive"],
  [202, "everyday", ["road", "trees", "sunset"], "Drive home"],
  [197, "everyday", ["railway", "forest"], "Old railway line"],
  [
    182,
    "everyday",
    ["wind turbines", "road", "winter"],
    "Wind farm on the coast",
  ],
  [24, "everyday", [], ""],
  [23, "everyday", [], ""],
  [56, "everyday", [], ""],
  [151, "everyday", [], ""],
  [140, "everyday", [], ""],

  [
    0,
    "office",
    ["laptop", "desk", "coffee", "office"],
    "Hot desk by the window",
  ],
  [1, "office", ["laptop", "work", "office"], "Deep work"],
  [3, "office", ["laptop", "phone", "office"], "Standup on the phone"],
  [7, "office", ["meeting", "tablet", "coffee", "office"], "Planning meeting"],
  [8, "office", ["laptop", "notebook", "desk"], "Desk setup"],
  [20, "office", ["desk", "design", "books"], "Design review"],
  [26, "office", ["gadgets", "flat lay"], "Everyday carry"],
  [36, "office", ["electronics", "flat lay", "camera"], "Camera teardown day"],
  [60, "office", ["computer", "desk", "flat lay"], "New workstation"],

  [92, "liis", ["beach", "pebbles", "sea"], "Pärnu beach"],
  [101, "liis", ["building", "bunker", "sky"], "Old bunker on the beach"],
  [129, "liis", ["bench", "couple", "sea"], "Mum and dad on the promenade"],
];

// Short clips made from a still, so the demo has videos without shipping video files.
export const clips: {
  from: number;
  trip: string;
  labels: string[];
  description: string;
  seconds: number;
}[] = [
  {
    from: 169,
    trip: "saaremaa",
    labels: ["dog", "dachshund", "video"],
    description: "The dogs on the lawn",
    seconds: 6,
  },
  {
    from: 15,
    trip: "norway",
    labels: ["waterfall", "video", "hiking"],
    description: "Sound of the waterfall",
    seconds: 8,
  },
  {
    from: 158,
    trip: "concert",
    labels: ["concert", "video", "music"],
    description: "Encore",
    seconds: 5,
  },
];

export const favorites = [169, 29, 177, 122, 164, 116, 65, 12, 71, 40];

export const albums: {
  owner: "mari" | "jaan";
  title: string;
  trips: string[];
  cover: number;
  shares: Partial<Record<"mari" | "jaan" | "liis", "view" | "add">>;
  shareToken?: string;
  extra?: { owner: "mari"; picsum: number[] };
}[] = [
  {
    owner: "mari",
    title: "Saaremaa summer",
    trips: ["saaremaa"],
    cover: 71,
    shares: { jaan: "view", liis: "view" },
  },
  {
    owner: "mari",
    title: "Lisbon",
    trips: ["lisbon"],
    cover: 155,
    shares: {},
    shareToken: "demo-lisbon-2025-link",
  },
  {
    owner: "mari",
    title: "Norway hike",
    trips: ["norway"],
    cover: 177,
    shares: {},
  },
  {
    owner: "mari",
    title: "Tuscany and the Loire",
    trips: ["tuscany", "loire"],
    cover: 116,
    shares: {},
  },
  {
    owner: "jaan",
    title: "Acme office",
    trips: ["office"],
    cover: 7,
    shares: { mari: "add", liis: "add" },
    extra: { owner: "mari", picsum: [2, 180] },
  },
];
