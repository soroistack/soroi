import { useState } from "react";

import { Button } from "../components/Button";
import { Crates } from "../components/Crates";
import { Days } from "../components/Days";
import { NavBar } from "../components/NavBar";
import { Times } from "../components/Times";

export default function BookPhone({
  small,
  start = null,
  done = false,
}: {
  small?: boolean;
  start?: string | null;
  done?: boolean;
}) {
  const [time, setTime] = useState(start);
  const [booked, setBooked] = useState(done);
  return (
    <div className="flex h-140 w-full flex-col overflow-hidden bg-(--cream)">
      <NavBar compact />
      <main className="flex flex-col gap-5 px-6 pt-6">
        <h1 className="font-(family-name:--heading) text-4xl leading-none font-bold tracking-tighter">
          Book a pressing time
        </h1>
        <Days />
        <Times
          small={small}
          picked={time}
          onPick={(next) => {
            setTime(next);
            setBooked(false);
          }}
        />
      </main>
      <footer className="mt-auto flex flex-col gap-5 bg-(--juice) px-6 py-6">
        <Crates />
        <Button wide onClick={() => setBooked(time !== null)}>
          {booked ? `See you at ${time}` : "Book it"}
        </Button>
      </footer>
    </div>
  );
}
