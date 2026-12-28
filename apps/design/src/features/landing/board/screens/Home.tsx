import { Button } from "../components/Button";
import { Crate } from "../components/Crate";
import { NavBar } from "../components/NavBar";

export default function Home() {
  return (
    <div className="relative flex h-205 w-full flex-col overflow-hidden bg-(--juice)">
      <NavBar />
      <main className="flex flex-1 flex-col items-start justify-center gap-9 px-16 pb-20">
        <h1 className="w-175 font-(family-name:--heading) text-8xl leading-none font-bold tracking-tighter">
          Bring your apples, take home the juice
        </h1>
        <p className="w-120 text-2xl leading-9">
          We press them while you wait. A crate of 20 kg gives about 12 litres.
        </p>
        <Button>Book a pressing time</Button>
      </main>
      <Crate className="absolute right-16 bottom-0 w-100" />
    </div>
  );
}
