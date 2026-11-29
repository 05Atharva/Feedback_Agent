import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { currentMonth } from "../lib/dates";
import { makeCategory, mockApi, renderApp } from "../test/utils";
import type { Summary, TrendPoint } from "../api/types";

afterEach(() => vi.unstubAllGlobals());

const summary: Summary = {
  month: "2026-03",
  incomeCents: 500000,
  expenseCents: 123450,
  netCents: 376550,
  byCategory: [
    { categoryId: 3, name: "Groceries", color: "#22c55e", totalCents: 60000 },
    { categoryId: 4, name: "Rent", color: "#ef4444", totalCents: 63450 },
  ],
  budgets: [
    { budgetId: 1, categoryId: 3, limitCents: 80000, spentCents: 60000, percentUsed: 75 },
    { budgetId: 2, categoryId: 4, limitCents: 50000, spentCents: 63450, percentUsed: 126.9 },
  ],
};
const trend: TrendPoint[] = Array.from({ length: 6 }, (_, i) => ({
  month: `2026-0${i + 1}`,
  incomeCents: 100000 * i,
  expenseCents: 50000 * i,
}));
const categories = [
  makeCategory({ id: 3, name: "Groceries", type: "expense", color: "#22c55e" }),
  makeCategory({ id: 4, name: "Rent", type: "expense", color: "#ef4444" }),
];

describe("DashboardPage", () => {
  it("shows formatted summary cards, budget progress with over-budget styling and the trend", async () => {
    const { calls } = mockApi({
      "GET /api/summary": () => ({ body: summary }),
      "GET /api/summary/trend": () => ({ body: trend }),
      "GET /api/categories": () => ({ body: categories }),
    });
    renderApp("/");
    expect(await screen.findByTestId("summary-income")).toHaveTextContent("$5,000.00");
    expect(screen.getByTestId("summary-expense")).toHaveTextContent("$1,234.50");
    expect(screen.getByTestId("summary-net")).toHaveTextContent("$3,765.50");
    expect(screen.getByTestId("month-select")).toHaveValue(currentMonth());

    const summaryCall = calls.find((c) => c.path === "/api/summary");
    expect(summaryCall?.search.get("month")).toBe(currentMonth());
    const trendCall = calls.find((c) => c.path === "/api/summary/trend");
    expect(trendCall?.search.get("end")).toBe(currentMonth());
    expect(trendCall?.search.get("months")).toBe("6");

    const legend = screen.getByRole("list", { name: "Spending legend" });
    expect(within(legend).getByText("Groceries")).toBeInTheDocument();
    expect(within(legend).getByText("$634.50")).toBeInTheDocument();

    const bars = await screen.findAllByRole("progressbar");
    expect(bars).toHaveLength(2);
    expect(bars[0]).not.toHaveAttribute("data-over");
    expect(bars[1]).toHaveAttribute("data-over", "true");
    expect(screen.getByText("Over budget")).toBeInTheDocument();
    expect(screen.getByTestId("trend-chart")).toBeInTheDocument();
    expect(screen.queryByTestId("empty-state")).not.toBeInTheDocument();
  });

  it("refetches when the month changes", async () => {
    const { calls } = mockApi({
      "GET /api/summary": () => ({ body: summary }),
      "GET /api/summary/trend": () => ({ body: trend }),
      "GET /api/categories": () => ({ body: categories }),
    });
    renderApp("/");
    await screen.findByTestId("summary-income");
    await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() => expect(calls.filter((c) => c.path === "/api/summary").length).toBe(2));
    const last = calls.filter((c) => c.path === "/api/summary").at(-1);
    expect(last?.search.get("month")).not.toBe(currentMonth());
  });

  it("shows an empty state with zeroed cards when there is no data", async () => {
    mockApi({
      "GET /api/summary": () => ({
        body: { month: currentMonth(), incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] },
      }),
      "GET /api/summary/trend": () => ({ body: trend.map((p) => ({ ...p, incomeCents: 0, expenseCents: 0 })) }),
      "GET /api/categories": () => ({ body: [] }),
    });
    renderApp("/");
    expect(await screen.findByTestId("empty-state")).toBeInTheDocument();
    expect(screen.getByTestId("summary-income")).toHaveTextContent("$0.00");
    expect(screen.getByTestId("summary-net")).toHaveTextContent("$0.00");
  });

  it("shows a readable error with a retry when the API fails", async () => {
    let fail = true;
    mockApi({
      "GET /api/summary": () =>
        fail
          ? { status: 500, body: { error: { code: "INTERNAL_ERROR", message: "Something broke on our side." } } }
          : { body: summary },
      "GET /api/summary/trend": () => ({ body: trend }),
      "GET /api/categories": () => ({ body: categories }),
    });
    renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent("Something broke on our side.");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("summary-income")).toHaveTextContent("$5,000.00");
  });
});
