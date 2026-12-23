import type {
  EntryData,
  GroupData,
  PersonData,
} from "~/features/entries/group-data";
import type { Share, Transfer } from "~/features/money/settle";
import { balancesOf, settlePlan } from "~/features/money/settle";
import { divide } from "~/features/money/split";

const person = (id: string, name: string): PersonData => ({
  id,
  name,
  userId: null,
  email: null,
  isYou: false,
  payTo: [],
  requested: false,
});

export const people = [
  person("liis", "Liis"),
  person("jaan", "Jaan"),
  person("mari", "Mari"),
  person("toomas", "Toomas"),
];

const everyone = people.map((item) => item.id);

export const nameOf = (id: string) =>
  people.find((item) => item.id === id)?.name ?? "";

export function expense(
  id: string,
  title: string,
  amount: number,
  payer: string,
  day: string,
  among = everyone,
): EntryData {
  const owed = divide(
    amount,
    among.map(() => 1),
  );
  return {
    id,
    kind: "expense",
    title,
    amount,
    day,
    splitMode: "equal",
    note: "",
    revision: 1,
    createdAt: new Date(`${day}T18:00:00Z`),
    confirmedAt: null,
    shares: everyone
      .filter((personId) => personId === payer || among.includes(personId))
      .map((personId) => ({
        entryId: id,
        personId,
        paid: personId === payer ? amount : 0,
        owed: owed[among.indexOf(personId)] ?? 0,
        weight: among.includes(personId) ? 1 : null,
      })),
  };
}

export const sauna = expense(
  "sauna",
  "Sauna by the sea",
  5040,
  "liis",
  "2026-12-12",
  ["liis", "jaan", "toomas"],
);

export const ferry = expense(
  "ferry",
  "Ferry, both ways",
  7160,
  "jaan",
  "2026-12-11",
);

export const groceries = expense(
  "groceries",
  "Groceries in Kärdla",
  5480,
  "mari",
  "2026-12-11",
);

const already = [
  ferry,
  groceries,
  sauna,
  expense("coffee", "Lighthouse coffee", 1240, "toomas", "2026-12-12"),
].flatMap((entry) => entry.shares);

export const dinner = expense(
  "dinner",
  "Dinner by the harbour",
  8040,
  "liis",
  "2026-12-12",
);

export const trip: GroupData = {
  id: "trip",
  name: "Weekend on Hiiumaa",
  currency: "EUR",
  updatedAt: new Date("2026-12-12T18:00:00Z"),
  people,
  entries: [],
  balances: [],
  plan: [],
  spent: 0,
};

// The balances of the trip with one more bill and the payments made since, and the plan that is left.
export function tripAfter(bill: Share[], payments: Transfer[]) {
  const paid = payments.flatMap(({ from, to, amount }) => [
    { personId: from, paid: amount, owed: 0 },
    { personId: to, paid: 0, owed: amount },
  ]);
  const balances = balancesOf(everyone, [...already, ...bill, ...paid]);
  return { balances, plan: settlePlan(balances) };
}

export const dinnerPayment = tripAfter(dinner.shares, []).plan[0]!;
