import type { TransitTrip } from "~/features/transit/trip";
import { TripOption } from "~/features/transit/components/TripOption";
import { TripSteps } from "~/features/transit/components/TripSteps";

export function TripResults({
  trips,
  selected,
  onSelect,
}: {
  trips: TransitTrip[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {trips.map((trip, index) => (
        <li key={index}>
          <TripOption
            trip={trip}
            selected={index === selected}
            onSelect={() => onSelect(index)}
          />
          {index === selected ? <TripSteps trip={trip} /> : null}
        </li>
      ))}
    </ul>
  );
}
