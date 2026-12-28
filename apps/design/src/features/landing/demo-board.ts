import type { ComponentType } from "react";
import { layoutBoard } from "~/features/board/board-layout";
import Book from "~/features/landing/board/screens/Book";
import BookPhone from "~/features/landing/board/screens/BookPhone";
import Home from "~/features/landing/board/screens/Home";
import HomePhone from "~/features/landing/board/screens/HomePhone";

export const BOARD_TITLE = "Tamme mahl";

export const demoScreens = [
  screen("home", "Home", "Home", 1200, 820),
  screen("home-phone", "Home, phone", "Home", 390, 560),
  screen("book", "Book a time", "Booking", 1200, 820),
  screen("book-phone", "Book a time, phone", "Booking", 390, 560),
];

export type DemoScreen = (typeof demoScreens)[number];

function screen(
  id: string,
  name: string,
  section: string,
  width: number,
  height: number,
) {
  return { id, name, section, width, height, version: 1 };
}

export const screenViews: Record<string, ComponentType<{ small?: boolean }>> = {
  home: Home,
  "home-phone": HomePhone,
  book: Book,
  "book-phone": BookPhone,
};

export const screenNames = new Map(
  demoScreens.map((item) => [item.id, item.name]),
);

// All of them in one row, for boards that do not show the sections.
export function rowOf(ids: string[]) {
  return layoutBoard(
    ids.map((id) => ({
      ...demoScreens.find((item) => item.id === id)!,
      section: "",
    })),
    {},
  );
}

export const people = {
  liis: { session: "liis", name: "Liis", hue: 285 },
  jaan: { session: "jaan", name: "Jaan", hue: 155 },
  you: { session: "you", name: "You", hue: 245 },
};
