export type Share = { personId: string; paid: number; owed: number };
export type Balance = { personId: string; net: number };
export type Transfer = { from: string; to: string; amount: number };

// Net per person: what they paid minus what they owe. Positive means the group owes them.
// Every person in `people` gets a row, also with no entries.
export function balancesOf(people: string[], shares: Share[]): Balance[] {
  const net = new Map(people.map((id) => [id, 0]));
  for (const share of shares) {
    net.set(
      share.personId,
      (net.get(share.personId) ?? 0) + share.paid - share.owed,
    );
  }
  return [...net].map(([personId, value]) => ({ personId, net: value }));
}

// Greedy plan: the one who owes most pays the one owed most, until all are even.
// It needs at most one transfer less than the people with a balance.
export function settlePlan(balances: Balance[]): Transfer[] {
  const order = new Map(balances.map((b, i) => [b.personId, i]));
  const byAmount = (a: Balance, b: Balance) =>
    Math.abs(b.net) - Math.abs(a.net) ||
    order.get(a.personId)! - order.get(b.personId)!;
  const debtors = balances
    .filter((b) => b.net < 0)
    .map((b) => ({ ...b }))
    .sort(byAmount);
  const creditors = balances
    .filter((b) => b.net > 0)
    .map((b) => ({ ...b }))
    .sort(byAmount);
  const plan: Transfer[] = [];
  while (debtors.length && creditors.length) {
    const debtor = debtors[0]!;
    const creditor = creditors[0]!;
    const amount = Math.min(-debtor.net, creditor.net);
    plan.push({ from: debtor.personId, to: creditor.personId, amount });
    debtor.net += amount;
    creditor.net -= amount;
    if (debtor.net === 0) debtors.shift();
    if (creditor.net === 0) creditors.shift();
    debtors.sort(byAmount);
    creditors.sort(byAmount);
  }
  return plan;
}
