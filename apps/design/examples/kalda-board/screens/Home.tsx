import { Button, HoursList, LoafCard, NavBar } from "../components";

export default function Home() {
  return (
    <div className="flex flex-col">
      <NavBar />
      <section className="grid grid-cols-[1.1fr_1fr] gap-16 px-16 pt-12 pb-24">
        <div className="flex flex-col justify-center gap-8">
          <h1 className="font-display text-7xl leading-[1.02] tracking-tight">
            Sourdough from Kalamaja, out of the oven at seven.
          </h1>
          <p className="text-crust-700 max-w-lg text-lg">
            Rye, spelt and a seeded loaf that sells out by noon. Order by 20:00
            and it waits for you on the shelf by the door.
          </p>
          <div className="flex gap-3">
            <Button>Pre-order for tomorrow</Button>
            <Button variant="quiet">See the Saturday stall</Button>
          </div>
        </div>
        <div className="bg-crust-200 min-h-[520px] rounded-3xl" />
      </section>
      <section className="flex flex-col gap-8 px-16 pb-24">
        <h2 className="font-display text-4xl">This week's bake</h2>
        <div className="grid grid-cols-4 gap-6">
          <LoafCard
            name="Kalda rye"
            note="Dark, sour, keeps for a week."
            price="4.80"
            left={6}
          />
          <LoafCard
            name="Spelt country"
            note="Open crumb, thin crust."
            price="5.20"
            left={11}
          />
          <LoafCard
            name="Seeded"
            note="Sunflower, flax and a lot of sesame."
            price="5.60"
            left={0}
          />
          <LoafCard
            name="Rhubarb bun"
            note="Back until the rhubarb runs out."
            price="2.90"
            left={23}
          />
        </div>
      </section>
      <section className="bg-crust-100 grid grid-cols-2 gap-16 px-16 py-20">
        <div className="flex flex-col gap-4">
          <h2 className="font-display text-4xl">Kalasadama 8, Tallinn</h2>
          <p className="text-crust-700">
            Two tables, one bench outside. Coffee from Paper Planes.
          </p>
        </div>
        <HoursList />
      </section>
    </div>
  );
}
