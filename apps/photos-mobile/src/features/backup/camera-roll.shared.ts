/** One photo or video in the phone's library. */
export type RollItem = {
  id: string;
  name: string;
  kind: "photo" | "video";
  /** Milliseconds since 1970. */
  created: number;
  /** Milliseconds since 1970. The phone moves it when the item changes. */
  modified: number;
  /** What the phone's image view can show without reading the original. */
  thumb: string;
};

/** One file of an item: the original, the edited version or the video of a Live Photo. */
export type RollPart = {
  uri: string;
  name: string;
  mime: string;
  size: number;
  /** A copy made for the backup. It goes away when the backup has read it. */
  temporary: boolean;
  /** Made new on each read, like a trimmed video, so its hash never matches twice. */
  exported: boolean;
};

export type Access = "all" | "limited" | "none";
