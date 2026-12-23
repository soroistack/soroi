import { DEMO_TODAY, summerAndBefore } from "~/features/landing/demo-library";
import { PhotoGrid } from "~/features/media/components/PhotoGrid";
import { TimelineScrubber } from "~/features/media/components/TimelineScrubber";
import { SCROLLER_ID } from "~/features/media/scrubber";

// The real timeline with its rail, in a box of its own.
export function YearsDemo() {
  return (
    <div
      id={SCROLLER_ID}
      role="region"
      aria-label="The demo photos by day, from July 2025 back to October 2023"
      tabIndex={0}
      className="photos-years bg-raised/60 rounded-panel relative flex"
    >
      <div className="min-w-0 flex-1 py-5 pl-4 sm:pl-6">
        <PhotoGrid
          months={summerAndBefore}
          today={DEMO_TODAY}
          selection={null}
        />
      </div>
      <TimelineScrubber months={summerAndBefore} />
    </div>
  );
}
