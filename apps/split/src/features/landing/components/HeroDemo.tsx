import type { Transfer } from "~/features/money/settle";
import { useRef, useState } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { useExpenseForm } from "~/features/entries/components/use-expense-form";
import { BillThreads } from "~/features/landing/components/BillThreads";
import { HeroBill } from "~/features/landing/components/HeroBill";
import { HeroPeople } from "~/features/landing/components/HeroPeople";
import { HeroPlan } from "~/features/landing/components/HeroPlan";
import {
  dinner,
  dinnerPayment,
  trip,
  tripAfter,
} from "~/features/landing/demo-trip";
import { heroFrames } from "~/features/landing/hero-script";
import { formatMoney } from "~/features/money/amount";
import { checkPayers } from "~/features/money/split";

const LAST = heroFrames.length - 1;

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: LAST,
    loop: false,
    stage,
  });
  const form = useExpenseForm(trip, dinner);
  const { scene } = heroFrames[film.index]!;
  const live = film.index === LAST;

  const adds =
    form.total !== null &&
    form.owedOf.size > 0 &&
    !checkPayers(form.total, form.payers);
  const bill =
    adds && (live || scene.counted)
      ? [
          ...form.payers.map((row) => ({ ...row, owed: 0 })),
          ...[...form.owedOf].map(([personId, owed]) => ({
            personId,
            paid: 0,
            owed,
          })),
        ]
      : [];

  const version = JSON.stringify([form.payers, [...form.owedOf]]);
  const [dinnerVersion] = useState(version);
  const [settled, setSettled] = useState<{ version: string; made: Transfer[] }>(
    { version: dinnerVersion, made: [dinnerPayment] },
  );
  const recorded = settled.version === version ? settled.made : [];
  const made = live ? recorded : scene.paid ? [dinnerPayment] : [];
  const { rows, plan, count, spent } = tripAfter(bill, made);

  const shown = live
    ? form
    : {
        ...form,
        title: scene.title,
        amount: scene.amount,
        total: scene.split ? form.total : null,
        owedOf: scene.split ? form.owedOf : new Map<string, number>(),
      };

  function playFrom(index: number) {
    form.setTitle(dinner.title);
    form.setAmount("80.40");
    form.setSeveral(false);
    form.setPayer("liis");
    form.changeMode("equal");
    form.setIncluded(new Set(trip.people.map((item) => item.id)));
    setSettled({ version: dinnerVersion, made: [dinnerPayment] });
    film.playFrom(index);
  }

  return (
    <TrailHero
      title={
        <>
          Someone{" "}
          <span className="whitespace-nowrap">
            <TrailWord>pays</TrailWord>,
          </span>{" "}
          all end up even
        </>
      }
      lead="Put in every bill and who shares it. Split adds them all up and finds the fewest payments back."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div ref={stage} className="split-stage">
        <HeroBill
          form={shown}
          onTouch={() => {
            if (!live) film.playFrom(LAST);
          }}
        />
        <div className="split-people">
          <div className="flex h-14 flex-col justify-center">
            <p className="font-display text-xl leading-tight font-medium tracking-tight">
              {trip.name}
            </p>
            <p className="text-fg-muted">
              {bill.length > 0
                ? "4 earlier bills and this one"
                : "4 bills are already in"}
              , {formatMoney(spent, "EUR")}
            </p>
          </div>
          <HeroPeople rows={rows} plan={plan} made={made} />
          <HeroPlan
            plan={plan}
            made={made}
            count={count}
            pressed={scene.pressed}
            onRecord={(move) => {
              if (live) setSettled({ version, made: [...made, move] });
            }}
          />
        </div>
        <div className="split-replay">
          <TrailReplay
            film={{ ...film, playFrom }}
            again="Pay for dinner again"
          />
        </div>
        <BillThreads
          stage={stage}
          to={
            (live ? adds : scene.split)
              ? [...form.owedOf].flatMap(([id, owed]) => (owed > 0 ? [id] : []))
              : []
          }
        />
      </div>
    </TrailHero>
  );
}
