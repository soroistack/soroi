export const weeks = ["N36", "N37", "N38", "N39", "N40", "N41", "N42", "N43", "N44"];

// Revenue in euros per week, this season and last.
export const revenueThisYear = [1180, 1420, 1650, 2310, 3980, 6240, 8920, 9810, 7460];
export const revenueLastYear = [960, 1100, 1390, 1880, 3120, 5410, 7650, 8890, 7020];

export const bookingsPerDay = [14, 18, 22, 19, 25, 27, 31, 24, 29, 33, 28, 30, 26, 32];

export const serviceMix = [
  { label: "Rehvivahetus kuni 16″", value: 412, tone: "accent" as const },
  { label: "Rehvivahetus 17 kuni 19″", value: 268, tone: "info" as const },
  { label: "Töökoja tööd", value: 96, tone: "success" as const },
  { label: "Rehvi parandus", value: 54, tone: "warning" as const },
  { label: "Muu", value: 31, tone: "neutral" as const },
];

export const areas = [
  { label: "Mustamäe", value: 4120, detail: "86 tööd" },
  { label: "Lasnamäe", value: 3870, detail: "81 tööd" },
  { label: "Viimsi", value: 3410, detail: "58 tööd" },
  { label: "Kristiine", value: 2240, detail: "47 tööd" },
  { label: "Haabersti", value: 1980, detail: "41 tööd" },
  { label: "Töökoda", value: 1760, detail: "33 tööd" },
];

export const weekdayLoad = [
  { label: "E", value: 31 },
  { label: "T", value: 28 },
  { label: "K", value: 34 },
  { label: "N", value: 30 },
  { label: "R", value: 36 },
  { label: "L", value: 22 },
  { label: "P", value: 0 },
];

// Night temperature forecast for 14 days. Winter tyres matter below +7 °C.
export const forecastDays = ["31.10", "1.11", "2.11", "3.11", "4.11", "5.11", "6.11", "7.11", "8.11", "9.11", "10.11", "11.11", "12.11", "13.11"];
export const nightTemps = [6, 5, 3, 2, 4, 1, -1, -2, 0, -3, -4, -2, -5, -6];
