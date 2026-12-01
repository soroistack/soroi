import type { Format } from "~/features/export/formats";
import { shapeOf } from "~/features/export/formats";

// Grid columns per preview shape, so tall stories and thin banners both get a sensible card size.
export function gridFor(format: Format) {
  switch (shapeOf(format.width, format.height)) {
    case "banner":
      return "grid grid-cols-1 gap-4";
    case "wide":
      return "grid grid-cols-1 gap-5 md:grid-cols-2";
    case "tall":
      return "grid grid-cols-2 gap-5 sm:grid-cols-3 xl:grid-cols-4";
    default:
      return "grid grid-cols-2 gap-5 xl:grid-cols-4";
  }
}
