import chair from "./pictures/chair.svg";
import jaanPicture from "./pictures/jaan.svg";
import liisPicture from "./pictures/liis.svg";
import mariPicture from "./pictures/mari.svg";
import toomasPicture from "./pictures/toomas.svg";

export type DemoPerson = {
  id: string;
  name: string;
  guest?: boolean;
  micOff?: boolean;
  // What the camera shows. Without it the tile has the initials, as when the camera is off.
  picture?: string;
};

export const MEETING = { title: "The sauna in Võsu", code: "vsu-saun-tmm" };

export const mari: DemoPerson = {
  id: "mari",
  name: "Mari Tamm",
  picture: mariPicture,
};
export const liis: DemoPerson = {
  id: "liis",
  name: "Liis Tamm",
  picture: liisPicture,
};
export const jaan: DemoPerson = {
  id: "jaan",
  name: "Jaan Tamm",
  picture: jaanPicture,
};
export const toomas: DemoPerson = {
  id: "toomas",
  name: "Toomas Kask",
  guest: true,
  picture: toomasPicture,
};

export const visitorPicture = chair;
