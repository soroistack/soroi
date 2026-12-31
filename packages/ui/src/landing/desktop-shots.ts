import type { LandingAppId } from "./landing-content";

import chat from "./desktop-shots/chat.webp?url";
import dayglass from "./desktop-shots/dayglass.webp?url";
import docs from "./desktop-shots/docs.webp?url";
import notes from "./desktop-shots/notes.webp?url";
import pdf from "./desktop-shots/pdf.webp?url";
import photos from "./desktop-shots/photos.webp?url";
import posts from "./desktop-shots/posts.webp?url";
import secrets from "./desktop-shots/secrets.webp?url";
import sheets from "./desktop-shots/sheets.webp?url";
import time from "./desktop-shots/time.webp?url";

type DesktopShot = { src: string; alt: string; width: number; height: number };

export const desktopShots: Partial<Record<LandingAppId, DesktopShot>> = {
  notes: { src: notes, alt: "Notes on the desktop: the list of pages and an open page", width: 1600, height: 1058 },
  docs: { src: docs, alt: "Docs on the desktop: an offer with a price table", width: 1600, height: 1058 },
  sheets: { src: sheets, alt: "Sheets on the desktop: a team budget with sums", width: 1600, height: 1058 },
  pdf: { src: pdf, alt: "PDF on the desktop: a marked-up lease and its page thumbnails", width: 1600, height: 1058 },
  secrets: { src: secrets, alt: "Secrets on the desktop: a login with its one-time code", width: 1600, height: 1024 },
  time: { src: time, alt: "Time on the desktop: a running timer and today's entries", width: 1600, height: 1000 },
  photos: { src: photos, alt: "Photos on the desktop: a backup of two folders", width: 1600, height: 1000 },
  chat: { src: chat, alt: "Chat on the desktop: a channel next to the list of channels and direct messages", width: 1600, height: 1058 },
  posts: { src: posts, alt: "Posts on the desktop: two questions, each with a drafted answer from one brand", width: 1600, height: 1000 },
  calendar: { src: dayglass, alt: "Dayglass on the desktop: a month and the events of the picked day", width: 1600, height: 1058 },
};
