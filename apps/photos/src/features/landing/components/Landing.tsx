import {
  TrailAgent,
  TrailChanges,
  TrailLanding,
  TrailLink,
  TrailPage,
  TrailSections,
  TrailShot,
} from "@soroi/ui";
import { FirstPhoto } from "~/features/landing/components/FirstPhoto";
import { HeroDemo } from "~/features/landing/components/HeroDemo";
import { MapDemo } from "~/features/landing/components/MapDemo";
import { PhotoPrint } from "~/features/landing/components/PhotoPrint";
import { SearchDemo } from "~/features/landing/components/SearchDemo";
import { YearsDemo } from "~/features/landing/components/YearsDemo";
import { libraryMonths } from "~/features/landing/demo-library";
import { landingShots } from "~/features/landing/landing-shots";
import { PhotoViewer } from "~/features/media/components/PhotoViewer";
import { gridOrder } from "~/features/media/grouping";
import { usePhotoParam } from "~/features/media/use-photo-param";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const demoPhotos = gridOrder(libraryMonths);

export function Landing() {
  const signInHref = accountLoginUrl("/");
  const viewer = usePhotoParam();
  return (
    <>
      <TrailLanding app="photos" domain={SOROI_DOMAIN} signInHref={signInHref}>
        <HeroDemo signInHref={signInHref} />
        <TrailSections>
          <p id="name" className="trail-statement font-display font-medium">
            Nobody looks for DSCF4071.JPG. You look for{" "}
            <TrailLink to="summer">that summer</TrailLink>
          </p>
          <TrailPage
            id="summer"
            title="That summer"
            sheet={PhotoPrint}
            back={{ id: "name", label: "Taken after DSCF4071.JPG" }}
            side="left"
            text="The rail on the right has a dot for every month with photos. Drag along it and the years go by. Open any of them."
            next={
              <>
                Some photos you only know by what was in them, like{" "}
                <TrailLink to="dogs">the dogs</TrailLink>
              </>
            }
          >
            <YearsDemo />
          </TrailPage>
          <TrailPage
            id="dogs"
            title="The dogs"
            sheet={PhotoPrint}
            back={{ id: "summer", label: "Taken after That summer" }}
            side="right"
            text="Search reads the labels and the description of a photo, its place and its date. Write them yourself, or let your own AI agent look at the photos and do it over MCP."
            next={
              <>
                And when only the place is left, there is{" "}
                <TrailLink to="map">the map</TrailLink>
              </>
            }
          >
            <SearchDemo />
          </TrailPage>
          <TrailPage
            id="map"
            title="The map"
            sheet={PhotoPrint}
            back={{ id: "dogs", label: "Taken after The dogs" }}
            side="left"
            text="Photos with a location lie where you took them. Open a stack to get closer, and the photos below follow."
            next={
              <>
                Go far enough out and you have{" "}
                <TrailLink to="app">all of them</TrailLink>
              </>
            }
          >
            <MapDemo onOpen={viewer.open} />
          </TrailPage>
          <section
            id="app"
            data-sheet="app"
            className="flex scroll-mt-10 flex-col gap-10"
          >
            <TrailShot
              wide={landingShots.main}
              phone={landingShots.phone}
              alt="The Soroi Photos timeline in July 2025, with the photos of every day side by side"
            />
            <div className="grid gap-6 lg:grid-cols-5 lg:gap-14">
              <h2 className="trail-heading font-display font-medium lg:col-span-2">
                All of them
              </h2>
              <p className="text-fg-muted text-lg leading-8 lg:col-span-3">
                The files stay as you took them, RAW and video too, and a file
                you upload twice is kept once. The desktop app for Linux and
                macOS backs up whole folders. What is only for you goes behind a
                password of its own. Albums and labels you can leave to{" "}
                <TrailLink to="mcp">your AI agent</TrailLink>
              </p>
            </div>
          </section>
          <TrailAgent
            back="Taken after All of them"
            side="left"
            sheet={PhotoPrint}
          />
          <TrailPage
            id="changes"
            title="Changes"
            sheet={PhotoPrint}
            back={{ id: "mcp", label: "Taken after Your AI agent" }}
            side="right"
            text="What is new in Photos, latest first."
            next={
              <>
                The next one on the roll is{" "}
                <TrailLink to="first">yours</TrailLink>
              </>
            }
          >
            <TrailChanges />
          </TrailPage>
          <section
            id="first"
            data-sheet="first"
            className="mx-auto w-full max-w-4xl scroll-mt-10"
          >
            <FirstPhoto signInHref={signInHref} />
          </section>
        </TrailSections>
      </TrailLanding>
      {viewer.photoId ? (
        <div className="photos-viewer">
          <PhotoViewer
            items={demoPhotos}
            photoId={viewer.photoId}
            onMove={viewer.move}
            onClose={viewer.close}
            shareToken="demo"
          />
        </div>
      ) : null}
    </>
  );
}
