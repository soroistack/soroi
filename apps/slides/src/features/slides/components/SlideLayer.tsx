import type { DeckLook, Slide } from "~/features/decks/deck";
import { cn } from "@soroi/ui";
import { ChartLayout } from "~/features/slides/components/ChartLayout";
import { CloseLayout } from "~/features/slides/components/CloseLayout";
import { CompareLayout } from "~/features/slides/components/CompareLayout";
import { CoverLayout } from "~/features/slides/components/CoverLayout";
import { ImageLayout } from "~/features/slides/components/ImageLayout";
import { NumbersLayout } from "~/features/slides/components/NumbersLayout";
import { PointLayout } from "~/features/slides/components/PointLayout";
import { QuoteLayout } from "~/features/slides/components/QuoteLayout";
import { SectionLayout } from "~/features/slides/components/SectionLayout";
import { StatementLayout } from "~/features/slides/components/StatementLayout";
import { TableLayout } from "~/features/slides/components/TableLayout";
import { TimelineLayout } from "~/features/slides/components/TimelineLayout";
import { lookStyle } from "~/features/slides/look";

/**
 * One slide at 1920x1080, scaled to the width of the nearest .slide-box. `shown` is how many
 * build items show; `drawing` plays the chart draw-in.
 */
export function SlideLayer({
  slide,
  look,
  shown = Infinity,
  drawing = false,
  className,
}: {
  slide: Slide;
  look: DeckLook;
  shown?: number;
  drawing?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "slide",
        look.theme === "dark" && "is-dark",
        slide.kind === "section" && "s-section",
        drawing && "is-drawing",
        className,
      )}
      style={lookStyle(look)}
    >
      {slide.kind === "cover" ? (
        <CoverLayout slide={slide} shown={shown} />
      ) : slide.kind === "section" ? (
        <SectionLayout slide={slide} shown={shown} />
      ) : slide.kind === "statement" ? (
        <StatementLayout slide={slide} shown={shown} />
      ) : slide.kind === "point" ? (
        <PointLayout slide={slide} shown={shown} />
      ) : slide.kind === "numbers" ? (
        <NumbersLayout slide={slide} shown={shown} />
      ) : slide.kind === "chart" ? (
        <ChartLayout slide={slide} shown={shown} />
      ) : slide.kind === "compare" ? (
        <CompareLayout slide={slide} shown={shown} />
      ) : slide.kind === "table" ? (
        <TableLayout slide={slide} shown={shown} />
      ) : slide.kind === "timeline" ? (
        <TimelineLayout slide={slide} shown={shown} />
      ) : slide.kind === "quote" ? (
        <QuoteLayout slide={slide} shown={shown} />
      ) : slide.kind === "image" ? (
        <ImageLayout slide={slide} shown={shown} />
      ) : (
        <CloseLayout slide={slide} shown={shown} />
      )}
    </div>
  );
}
