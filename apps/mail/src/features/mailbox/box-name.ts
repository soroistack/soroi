export const ALL_BOXES = 0;

export const boxName = (box: number) =>
  box === ALL_BOXES ? "all" : String(box);

export const boxNumber = (name = "1") =>
  name === "all" ? ALL_BOXES : Number(name);
