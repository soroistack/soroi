import { GlobeFallback } from "~/features/globe/components/GlobeFallback";
import { Reveal } from "~/features/landing/components/Reveal";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { LOCATIONS } from "~/features/locations/locations";

const MAP_LOCATIONS = LOCATIONS.map((location) => ({
  code: location.code,
  city: location.city,
  country: location.country,
  lat: location.lat,
  lng: location.lng,
  satellites: 1,
}));

const COUNTRIES = [
  { name: "Germany", codes: ["fsn1", "nbg1"] },
  { name: "Finland", codes: ["hel1"] },
  { name: "United States", codes: ["ash", "hil"] },
  { name: "Singapore", codes: ["sin"] },
] as const;

const cityOf = (code: string) =>
  LOCATIONS.find((location) => location.code === code)?.city ?? code;

export function LocationsSection() {
  return (
    <section
      aria-labelledby="locations-heading"
      className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16"
    >
      <div className="flex flex-col gap-8">
        <SectionIntro id="locations-heading" title="Where it runs">
          <p>
            Hetzner data centers in Europe, the US and Singapore. Orbit picks
            the one nearest to you. You can choose another for each app.
          </p>
        </SectionIntro>
        <Reveal>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            {COUNTRIES.map((country) => (
              <div key={country.name} className="flex flex-col gap-0.5">
                <dt className="text-fg font-medium">{country.name}</dt>
                <dd className="text-fg-muted text-sm">
                  {country.codes.map(cityOf).join(", ")}
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
      <div className="w-full">
        <GlobeFallback locations={MAP_LOCATIONS} />
      </div>
    </section>
  );
}
