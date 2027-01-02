import type { AccessLevel } from "~/features/calendars/access";
import { useState } from "react";
import { LiisCalendar } from "~/features/landing/components/LiisCalendar";
import { SharingCard } from "~/features/landing/components/SharingCard";

const LIIS = "Liis Tamm";

export function ShareDemo() {
  const [access, setAccess] = useState<Record<string, AccessLevel>>({
    [LIIS]: "view",
    "Jaan Tamm": "edit",
  });
  return (
    <div className="flex flex-col gap-3">
      <SharingCard
        access={access}
        onChange={(name, level) =>
          setAccess((current) => ({ ...current, [name]: level }))
        }
      />
      <LiisCalendar access={access[LIIS]!} />
    </div>
  );
}
