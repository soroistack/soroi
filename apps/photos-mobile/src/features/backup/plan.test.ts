import { describe, expect, it } from "vitest";
import {
  chunks,
  headline,
  liveVideoName,
  mimeOf,
  networkAllows,
  uploadOutcome,
} from "~/features/backup/plan";

describe("mimeOf", () => {
  it("knows the server's types, in any case", () => {
    expect(mimeOf("IMG_0001.HEIC")).toBe("image/heic");
    expect(mimeOf("IMG_0002.DNG")).toBe("image/x-adobe-dng");
    expect(mimeOf("clip.MOV")).toBe("video/quicktime");
    expect(mimeOf("notes.txt")).toBeNull();
    expect(mimeOf("heic")).toBeNull();
  });
});

describe("liveVideoName", () => {
  it("gives the video the photo's name", () => {
    expect(liveVideoName("IMG_0001.HEIC", "FullSizeRender.mov")).toBe(
      "IMG_0001.MOV",
    );
    expect(liveVideoName("IMG_0001.JPG", "")).toBe("IMG_0001.MOV");
  });
});

describe("networkAllows", () => {
  it("waits for Wi-Fi only when asked", () => {
    expect(networkAllows("CELLULAR", true)).toBe(false);
    expect(networkAllows("WIFI", true)).toBe(true);
    expect(networkAllows("ETHERNET", true)).toBe(true);
    expect(networkAllows("CELLULAR", false)).toBe(true);
  });
});

describe("chunks", () => {
  it("splits into runs", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunks([], 3)).toEqual([]);
  });
});

describe("uploadOutcome", () => {
  it("reads the server's answers", () => {
    expect(uploadOutcome(200, '{"status":"added","id":"x"}')).toEqual({
      kind: "done",
      added: true,
    });
    expect(uploadOutcome(200, '{"status":"duplicate"}')).toEqual({
      kind: "done",
      added: false,
    });
    expect(uploadOutcome(401, "")).toEqual({ kind: "signed-out" });
    expect(
      uploadOutcome(415, '{"message":"a.txt is not a photo or a video."}'),
    ).toEqual({ kind: "refused", message: "a.txt is not a photo or a video." });
    expect(uploadOutcome(502, "<html>")).toEqual({
      kind: "failed",
      message: "Soroi Photos answered 502.",
    });
  });
});

describe("headline", () => {
  it("says what the backup does", () => {
    expect(headline("idle", 0, null)).toBe("Backed up");
    expect(headline("uploading", 1204, null)).toBe(
      "Backing up · 1,204 items left",
    );
    expect(headline("waiting-wifi", 1, null)).toBe(
      "Waiting for Wi-Fi · 1 item left",
    );
  });
});
