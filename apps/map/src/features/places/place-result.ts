/** A place as the API returns it to the web and phone apps. */
export type PlaceResult = {
  id: string;
  name: string;
  kind: string;
  address: string;
  area: string;
  postal?: string;
  position: [lng: number, lat: number];
  // Metres from the point the search was near, when one was given.
  distance?: number;
};
