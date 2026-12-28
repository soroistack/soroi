import { useState } from "react";

import { Button } from "../components/Button";
import { Crate } from "../components/Crate";
import { Crates } from "../components/Crates";
import { Days } from "../components/Days";
import { NavBar } from "../components/NavBar";
import { Times } from "../components/Times";

export default function Book({ small }: { small?: boolean }) {
  const [time, setTime] = useState<string | null>(null);
  const [booked, setBooked] = useState(false);
  return (
    <div className="flex h-205 w-full flex-col overflow-hidden bg-(--cream)">
      <NavBar />
      <main className="grid flex-1 grid-cols-[1fr_24rem] gap-16 px-16 pt-14">
        <div className="flex flex-col gap-8">
          <h1 className="font-(family-name:--heading) text-7xl leading-none font-bold tracking-tighter">
            Book a pressing time
          </h1>
          <Days />
          <Times small={small} picked={time} onPick={setTime} />
        </div>
        <aside className="relative flex flex-col gap-6 overflow-hidden rounded-t-3xl bg-(--juice) p-8">
          <Crates />
          <Button wide onClick={() => setBooked(time !== null)}>
            {booked ? `See you at ${time}` : "Book it"}
          </Button>
          <Crate className="relative mx-auto mt-auto -mb-8 w-64" />
        </aside>
      </main>
    </div>
  );
}
