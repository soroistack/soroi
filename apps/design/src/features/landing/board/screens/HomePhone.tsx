import { Button } from "../components/Button";
import { Crate } from "../components/Crate";
import { NavBar } from "../components/NavBar";

export default function HomePhone() {
  return (
    <div className="relative flex h-140 w-full flex-col overflow-hidden bg-(--juice)">
      <NavBar compact />
      <main className="flex flex-col gap-6 px-6 pt-7">
        <h1 className="font-(family-name:--heading) text-5xl leading-none font-bold tracking-tighter">
          Bring your apples, take home the juice
        </h1>
        <Button wide>Book a pressing time</Button>
      </main>
      <Crate className="relative mx-auto mt-auto w-60" />
    </div>
  );
}
