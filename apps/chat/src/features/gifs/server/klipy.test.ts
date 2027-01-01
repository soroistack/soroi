import { afterEach, expect, it, vi } from "vitest";
import { searchGifs } from "~/features/gifs/server/klipy";

afterEach(() => vi.unstubAllGlobals());

const base =
  "https://static.klipy.com/ii/935d7ab9d8c6202580a668421940ec81/14/af";
const file = (name: string, size: number) => ({
  url: `${base}/${name}`,
  width: size,
  height: size,
  size: 80118,
});
// The answer of the search endpoint in KLIPY's docs, cut to the formats we ask for.
const answer = {
  result: true,
  data: {
    data: [
      {
        id: 8041071659142944,
        slug: "hello-hi-662",
        title: "Hello",
        file: {
          hd: {
            webp: file("eUbp2uNc.webp", 498),
            jpg: file("LyWpim71.jpg", 498),
          },
          md: {
            webp: file("JUYsGsrc.webp", 498),
            jpg: file("UsX8Vqtm.jpg", 498),
          },
          sm: {
            webp: file("SE72470w.webp", 220),
            jpg: file("uvntdY4w.jpg", 220),
          },
          xs: {
            webp: file("Sp4pln3Z.webp", 90),
            jpg: file("cGfi4U83.jpg", 90),
          },
        },
        tags: [],
        type: "gif",
        blur_preview: "data:image/jpeg;base64,",
      },
    ],
    current_page: 1,
    per_page: 24,
    has_next: true,
  },
};

it("asks KLIPY for G rated GIFs only and maps its answer", async () => {
  const fetch = vi.fn((_url: string) => Promise.resolve(Response.json(answer)));
  vi.stubGlobal("fetch", fetch);
  expect(await searchGifs("face palm")).toEqual([
    {
      id: "hello-hi-662",
      title: "Hello",
      url: `${base}/JUYsGsrc.webp`,
      preview: `${base}/SE72470w.webp`,
      still: `${base}/uvntdY4w.jpg`,
      ratio: 1,
    },
  ]);
  const url = new URL(fetch.mock.calls[0]![0]);
  expect(url.pathname).toBe("/api/v1/test-klipy-key/gifs/search");
  expect(url.searchParams.get("q")).toBe("face palm");
  expect(url.searchParams.get("content_filter")).toBe("high");
});

it("leaves out a GIF whose files are on another host", async () => {
  const [gif] = answer.data.data;
  const elsewhere = (size: "md" | "sm", kind: "webp" | "jpg") => {
    const copy = structuredClone(gif!);
    copy.file[size][kind].url = "https://tracker.test/a.webp";
    return copy;
  };
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      Response.json({
        data: {
          data: [
            elsewhere("md", "webp"),
            elsewhere("sm", "webp"),
            elsewhere("sm", "jpg"),
            gif,
          ],
        },
      }),
    ),
  );
  expect(await searchGifs("wow")).toHaveLength(1);
});

it("tells KLIPY nothing about the person", async () => {
  const fetch = vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(Response.json(answer)),
  );
  vi.stubGlobal("fetch", fetch);
  await searchGifs("wow");
  const [url, init] = fetch.mock.calls[0]!;
  expect([...new URL(url).searchParams.keys()].sort()).toEqual([
    "content_filter",
    "format_filter",
    "per_page",
    "q",
  ]);
  expect(Object.keys(init ?? {})).toEqual(["signal"]);
});

it("fails without the key in the error", async () => {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response("slow down", { status: 429 })),
  );
  await expect(searchGifs("wow")).rejects.toThrow(/^KLIPY answered 429$/);
});
