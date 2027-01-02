export type ResultTile = {
  label: string;
  value: string;
  now: number | null;
  before: number | null;
  // Whether more is better. Null for spend, which is neither.
  moreIsBetter: boolean | null;
  series: (number | null)[];
};
