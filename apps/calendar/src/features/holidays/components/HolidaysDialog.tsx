import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// The browser's region, e.g. "EE" from "et-EE". A first guess when no country is set.
function guessCountry() {
  const region = new Intl.Locale(navigator.language).maximize().region;
  return region ?? "";
}

export function HolidaysDialog({
  country,
  onSave,
  onClose,
}: {
  country: string | null;
  onSave: (country: string | null) => void;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const countries = useQuery(trpc.calendars.holidayCountries.queryOptions());
  const [picked, setPicked] = useState(country ?? guessCountry());
  const known = countries.data ?? [];
  const value = known.some((row) => row.code === picked) ? picked : "";

  return (
    <Modal title="Public holidays" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(value || null);
          onClose();
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Country</span>
          <select
            value={value}
            disabled={countries.isPending}
            onChange={(event) => setPicked(event.target.value)}
            className={cn(inputClasses, "h-10 cursor-pointer")}
          >
            <option value="">
              {countries.isPending ? "Loading countries…" : "No holidays"}
            </option>
            {known.map((row) => (
              <option key={row.code} value={row.code}>
                {row.name}
              </option>
            ))}
          </select>
        </label>
        {countries.isSuccess && known.length === 0 ? (
          <p className="text-danger text-caption">
            The holiday service does not answer. Try again later.
          </p>
        ) : null}
        <p className="text-fg-subtle text-caption">
          Days off for the whole country, from the free Nager.Date service. Only
          you see them.
        </p>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
