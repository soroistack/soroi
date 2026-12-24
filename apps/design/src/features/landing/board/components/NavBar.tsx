import { Apple } from "./Apple";
import { Button } from "./Button";

export function NavBar({ compact = false }: { compact?: boolean }) {
  return (
    <header
      className={`flex items-center whitespace-nowrap ${compact ? "gap-3 px-6 pt-5" : "gap-10 px-16 pt-10"}`}
    >
      <span
        className={`mr-auto flex items-center gap-2 font-semibold tracking-tight ${compact ? "text-xl" : "text-3xl"}`}
      >
        <Apple className={compact ? "size-7" : "size-10"} />
        Tamme mahl
      </span>
      {compact ? (
        <span className="text-sm">Paistu, Viljandimaa</span>
      ) : (
        <>
          <span className="text-lg">Prices</span>
          <span className="text-lg">Getting here</span>
          <Button>Book a time</Button>
        </>
      )}
    </header>
  );
}
