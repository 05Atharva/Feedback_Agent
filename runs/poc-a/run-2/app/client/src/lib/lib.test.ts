import { describe, expect, it } from "vitest";
import { centsToDecimal, decimalToCents, formatCents, formatCompactCents } from "./money";
import { currentMonth, formatDate, isValidDate, isValidMonth, monthLabel, shiftMonth, todayISO } from "./dates";
import { validateAmount, validateBudgetForm, validateCategoryForm, validateTransactionForm } from "./validation";
import { budgetTone } from "./budget";
import type { Category } from "../api/types";

describe("money", () => {
  it("formats cents as en-US USD", () => {
    expect(formatCents(123450)).toBe("$1,234.50");
    expect(formatCents(0)).toBe("$0.00");
    expect(formatCents(5)).toBe("$0.05");
    expect(formatCents(-1200)).toBe("-$12.00");
    expect(formatCents(100000000)).toBe("$1,000,000.00");
  });

  it("formats compact axis labels", () => {
    expect(formatCompactCents(123450)).toBe("$1.2K");
  });

  it("converts decimals to cents without float errors", () => {
    expect(decimalToCents("12.50")).toBe(1250);
    expect(decimalToCents("12.5")).toBe(1250);
    expect(decimalToCents("12")).toBe(1200);
    expect(decimalToCents(".5")).toBe(50);
    expect(decimalToCents("1,234.56")).toBe(123456);
    expect(decimalToCents("0.29")).toBe(29);
    expect(decimalToCents("19.99")).toBe(1999);
    expect(decimalToCents("1.15")).toBe(115);
    expect(decimalToCents(" 8.20 ")).toBe(820);
  });

  it("rejects malformed amounts", () => {
    for (const bad of ["", "abc", "1.234", "-5", "1e3", "1.2.3", "$5", "."]) {
      expect(decimalToCents(bad)).toBeNull();
    }
    expect(decimalToCents("9".repeat(20))).toBeNull();
  });

  it("converts cents to decimal strings", () => {
    expect(centsToDecimal(1250)).toBe("12.50");
    expect(centsToDecimal(5)).toBe("0.05");
    expect(centsToDecimal(100000000)).toBe("1000000.00");
    expect(centsToDecimal(-250)).toBe("-2.50");
  });
});

describe("dates", () => {
  it("builds today and current month strings", () => {
    const d = new Date(2026, 2, 5);
    expect(todayISO(d)).toBe("2026-03-05");
    expect(currentMonth(d)).toBe("2026-03");
  });

  it("validates months and dates", () => {
    expect(isValidMonth("2026-12")).toBe(true);
    expect(isValidMonth("2026-13")).toBe(false);
    expect(isValidMonth("")).toBe(false);
    expect(isValidDate("2026-02-28")).toBe(true);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2024-02-29")).toBe(true);
    expect(isValidDate("2026-2-3")).toBe(false);
  });

  it("shifts months across year boundaries", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-03", 0)).toBe("2026-03");
  });

  it("formats labels", () => {
    expect(monthLabel("2026-03")).toBe("March 2026");
    expect(monthLabel("2026-03", "short")).toBe("Mar");
    expect(formatDate("2026-03-09")).toBe("Mar 9, 2026");
  });
});

describe("budgetTone", () => {
  it("classifies usage", () => {
    expect(budgetTone(10)).toBe("ok");
    expect(budgetTone(80)).toBe("warn");
    expect(budgetTone(100)).toBe("warn");
    expect(budgetTone(100.1)).toBe("over");
  });
});

const cats: Category[] = [
  { id: 1, name: "Food", type: "expense", color: "#111111", createdAt: "", updatedAt: "" },
  { id: 2, name: "Salary", type: "income", color: "#222222", createdAt: "", updatedAt: "" },
];

describe("validation", () => {
  it("validates amounts", () => {
    expect(validateAmount("", "Amount")).toMatch(/required/);
    expect(validateAmount("abc", "Amount")).toMatch(/number/);
    expect(validateAmount("0", "Amount")).toMatch(/greater than 0/);
    expect(validateAmount("1000000.01", "Amount")).toMatch(/exceed/);
    expect(validateAmount("1000000", "Amount")).toBeUndefined();
    expect(validateAmount("0.01", "Limit")).toBeUndefined();
  });

  it("validates a transaction form", () => {
    const ok = { type: "expense" as const, amount: "5", categoryId: "1", date: "2026-03-01", description: "x", notes: "" };
    expect(validateTransactionForm(ok, cats)).toEqual({});
    const bad = validateTransactionForm({ ...ok, amount: "", categoryId: "", date: "", description: "  " }, cats);
    expect(Object.keys(bad).sort()).toEqual(["amount", "categoryId", "date", "description"]);
    expect(validateTransactionForm({ ...ok, categoryId: "2" }, cats).categoryId).toMatch(/expense/);
    expect(validateTransactionForm({ ...ok, date: "2026-02-30" }, cats).date).toMatch(/valid/);
    expect(validateTransactionForm({ ...ok, description: "a".repeat(121) }, cats).description).toMatch(/120/);
    expect(validateTransactionForm({ ...ok, notes: "a".repeat(501) }, cats).notes).toMatch(/500/);
  });

  it("validates a category form", () => {
    expect(validateCategoryForm({ name: "Food", type: "expense", color: "#AABBCC" })).toEqual({});
    const bad = validateCategoryForm({ name: " ", type: "expense", color: "red" });
    expect(bad.name).toBeDefined();
    expect(bad.color).toBeDefined();
    expect(validateCategoryForm({ name: "a".repeat(41), type: "income", color: "#aabbcc" }).name).toMatch(/40/);
  });

  it("validates a budget form", () => {
    expect(validateBudgetForm({ categoryId: "1", limit: "100" })).toEqual({});
    expect(validateBudgetForm({ categoryId: "", limit: "" })).toEqual({
      categoryId: expect.any(String),
      limit: expect.any(String),
    });
  });
});
