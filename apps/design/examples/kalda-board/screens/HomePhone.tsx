import { Button, HoursList, LoafCard, NavBar } from "../components";

export default function HomePhone() {
  return (
    <div className="flex h-[844px] flex-col overflow-y-auto">
      <NavBar compact />
      <section className="flex flex-col gap-5 px-6 pt-4 pb-10">
        <h1 className="font-display text-[44px] leading-[1.05] tracking-tight">
          Sourdough from Kalamaja.
        </h1>
        <p className="text-crust-700">Order by 20:00, pick it up from 7:30.</p>
        <Button wide>Pre-order for tomorrow</Button>
      </section>
      <section className="bg-crust-100 px-6 py-6">
        <HoursList />
      </section>
      <section className="flex flex-col gap-4 px-6 py-8">
        <h2 className="font-display text-2xl">This week</h2>
        <LoafCard
          name="Kalda rye"
          note="Dark, sour, keeps for a week."
          price="4.80"
          left={6}
        />
        <LoafCard
          name="Seeded"
          note="Sunflower, flax and a lot of sesame."
          price="5.60"
          left={0}
        />
      </section>
    </div>
  );
}
