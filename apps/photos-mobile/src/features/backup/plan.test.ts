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
  it("knows the server's types in any case, and lets an unknown file go", () => {
    expect(mimeOf("IMG_0001.HEIC", "photo")).toBe("image/heic");
    expect(mimeOf("clip.MOV", "video")).toBe("video/quicktime");
    expect(mimeOf("IMG_0002.INSP", "photo")).toBe("image/unknown");
    expect(mimeOf("20261208", "video")).toBe("video/unknown");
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
  it("keeps Wi-Fi only off mobile data", () => {
    expect(networkAllows("mobile", true)).toBe(false);
    expect(networkAllows("wifi", true)).toBe(true);
    expect(networkAllows("mobile", false)).toBe(true);
    expect(networkAllows("none", false)).toBe(false);
  });
});

describe("chunks", () => {
  it("splits into runs", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunks([], 3)).toEqual([]);
  });
});

describe("uploadOutcome", () => {
  it("takes only an answer with the file's own hash as backed up", () => {
    const added = '{"status":"added","sha256":"aa"}';
    expect(uploadOutcome(200, added, "aa")).toEqual({ kind: "done" });
    expect(uploadOutcome(200, added, "bb").kind).toBe("failed");
    expect(uploadOutcome(200, "<html>Hotel Wi-Fi</html>", "aa").kind).toBe(
      "failed",
    );
    expect(uploadOutcome(401, "", "aa")).toEqual({ kind: "signed-out" });
  });

  it("gives up on a file only when the server itself refuses it", () => {
    expect(uploadOutcome(415, '{"message":"Not a photo."}', "aa")).toEqual({
      kind: "refused",
      message: "Not a photo.",
    });
    expect(uploadOutcome(413, "<html>nginx</html>", "aa").kind).toBe("failed");
  });
});

describe("headline", () => {
  it("says what the backup does and what waits", () => {
    expect(headline("idle", 0)).toBe("Everything is backed up");
    expect(headline("uploading", 1204)).toBe("Backing up · 1,204 items left");
    expect(headline("waiting-wifi", 1)).toBe("Waiting for Wi-Fi · 1 item left");
  });
});
