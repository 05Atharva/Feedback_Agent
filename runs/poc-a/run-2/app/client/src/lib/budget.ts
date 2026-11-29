export type BudgetTone = "ok" | "warn" | "over";

/** Visual state of a budget: over 100% is "over", 80% and above is "warn". */
export function budgetTone(percent: number): BudgetTone {
  if (percent > 100) return "over";
  if (percent >= 80) return "warn";
  return "ok";
}
