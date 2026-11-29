import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeCategory, makeTransaction, mockApi, renderApp } from "../test/utils";
import type { Transaction } from "../api/types";
import * as download from "../lib/download";

afterEach(() => vi.unstubAllGlobals());

const categories = [
  makeCategory({ id: 1, name: "Groceries", type: "expense", color: "#22c55e" }),
  makeCategory({ id: 2, name: "Rent", type: "expense", color: "#ef4444" }),
  makeCategory({ id: 3, name: "Salary", type: "income", color: "#0ea5e9" }),
];

function listRoutes(rows: Transaction[], total = rows.length) {
  return {
    "GET /api/categories": () => ({ body: categories }),
    "GET /api/transactions": () => ({ body: { data: rows, page: 1, pageSize: 20, total } }),
  };
}

describe("TransactionsPage list", () => {
  it("renders rows with category dot, type distinction and formatted amounts", async () => {
    mockApi(
      listRoutes([
        makeTransaction({ id: 1, description: "Weekly shop", categoryId: 1, amountCents: 123456 }),
        makeTransaction({ id: 2, description: "March pay", type: "income", categoryId: 3, amountCents: 500000 }),
      ]),
    );
    renderApp("/transactions");
    const rows = await screen.findAllByTestId("transaction-row");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Weekly shop")).toBeInTheDocument();
    expect(within(rows[0]).getByText("$1,234.56")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Expense")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Groceries")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Income")).toBeInTheDocument();
    expect(within(rows[1]).getByText("$5,000.00")).toBeInTheDocument();
    expect(within(rows[0]).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(within(rows[0]).getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("shows an empty state when nothing matches", async () => {
    mockApi(listRoutes([]));
    renderApp("/transactions");
    expect(await screen.findByTestId("empty-state")).toHaveTextContent("No transactions yet");
  });

  it("surfaces a server error", async () => {
    mockApi({
      "GET /api/categories": () => ({ body: categories }),
      "GET /api/transactions": () => ({ status: 400, body: { error: { code: "VALIDATION_ERROR", message: "Bad query." } } }),
    });
    renderApp("/transactions");
    expect(await screen.findByRole("alert")).toHaveTextContent("Bad query.");
  });

  it("applies type, category and sort filters and resets to page 1", async () => {
    const { calls } = mockApi(listRoutes([makeTransaction({ id: 1 })], 45));
    renderApp("/transactions");
    await screen.findAllByTestId("transaction-row");
    await userEvent.click(screen.getByTestId("pagination-next"));
    await waitFor(() => expect(calls.at(-1)?.search.get("page")).toBe("2"));

    const type = screen.getByTestId("filter-type");
    expect(within(type).getAllByRole("option").map((o) => (o as HTMLOptionElement).value)).toEqual(["", "expense", "income"]);
    await userEvent.selectOptions(type, "income");
    await waitFor(() => {
      const last = calls.at(-1)!;
      expect(last.search.get("type")).toBe("income");
      expect(last.search.get("page")).toBe("1");
    });
    // Category filter only lists categories for the selected type.
    const catFilter = screen.getByTestId("filter-category");
    expect(within(catFilter).getAllByRole("option").map((o) => o.textContent)).toEqual(["All categories", "Salary"]);

    await userEvent.selectOptions(screen.getByLabelText("Sort by"), "-amount");
    await waitFor(() => expect(calls.at(-1)?.search.get("sort")).toBe("-amount"));
    await userEvent.type(screen.getByLabelText("From"), "2026-03-01");
    await waitFor(() => expect(calls.at(-1)?.search.get("from")).toBe("2026-03-01"));
  });

  it("sends the search text to the server", async () => {
    const { calls } = mockApi(listRoutes([makeTransaction({ id: 1 })]));
    renderApp("/transactions");
    await screen.findAllByTestId("transaction-row");
    await userEvent.type(screen.getByTestId("search-input"), "coffee");
    await waitFor(() => expect(calls.at(-1)?.search.get("q")).toBe("coffee"));
  });

  it("warns about an inverted date range instead of querying", async () => {
    const { calls } = mockApi(listRoutes([makeTransaction({ id: 1 })]));
    renderApp("/transactions");
    await screen.findAllByTestId("transaction-row");
    await userEvent.type(screen.getByLabelText("From"), "2026-03-10");
    await userEvent.type(screen.getByLabelText("To"), "2026-03-01");
    expect(await screen.findByTestId("form-error")).toHaveTextContent(/start date/);
    expect(calls.at(-1)?.search.get("to")).toBeNull();
  });
});

describe("TransactionsPage collapsible filters", () => {
  it("keeps search and type visible and collapses the rest behind a Filters toggle with a count", async () => {
    mockApi(listRoutes([makeTransaction({ id: 1 })]));
    renderApp("/transactions");
    await screen.findAllByTestId("transaction-row");
    const toggle = screen.getByRole("button", { name: "Filters" });
    const panel = screen.getByTestId("filters-panel");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(panel).toHaveClass("hidden");
    // Always-visible controls are not inside the collapsible panel; everything stays in the DOM.
    expect(panel).not.toContainElement(screen.getByTestId("search-input"));
    expect(panel).not.toContainElement(screen.getByTestId("filter-type"));
    expect(panel).toContainElement(screen.getByLabelText("Sort by"));
    expect(panel).toContainElement(screen.getByLabelText("From"));
    expect(screen.queryByTestId("filter-count")).not.toBeInTheDocument();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveClass("hidden");
    await userEvent.selectOptions(screen.getByLabelText("Sort by"), "amount");
    await userEvent.type(screen.getByLabelText("From"), "2026-03-01");
    expect(screen.getByTestId("filter-count")).toHaveTextContent("2");
  });
});

describe("TransactionsPage pagination", () => {
  it("uses the server total, page size 20, and disables edges", async () => {
    const { calls } = mockApi(listRoutes([makeTransaction({ id: 1 })], 45));
    renderApp("/transactions");
    await screen.findAllByTestId("transaction-row");
    expect(calls.find((c) => c.path === "/api/transactions")?.search.get("pageSize")).toBe("20");
    expect(screen.getByText(/page 1 of 3/)).toBeInTheDocument();
    expect(screen.getByTestId("pagination-prev")).toBeDisabled();
    await userEvent.click(screen.getByTestId("pagination-next"));
    await waitFor(() => expect(screen.getByText(/page 2 of 3/)).toBeInTheDocument());
    await userEvent.click(screen.getByTestId("pagination-next"));
    await waitFor(() => expect(screen.getByText(/page 3 of 3/)).toBeInTheDocument());
    expect(screen.getByTestId("pagination-next")).toBeDisabled();
    await userEvent.click(screen.getByTestId("pagination-prev"));
    await waitFor(() => expect(calls.at(-1)?.search.get("page")).toBe("2"));
  });
});

describe("TransactionsPage form", () => {
  beforeEach(() => {
    vi.spyOn(download, "downloadBlob").mockImplementation(() => undefined);
  });

  it("validates fields and shows form-error messages next to them", async () => {
    const { calls } = mockApi(listRoutes([]));
    renderApp("/transactions");
    await screen.findByTestId("empty-state");
    await userEvent.click(screen.getByRole("button", { name: "Add transaction" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.clear(within(dialog).getByLabelText("Date"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    const errors = within(dialog).getAllByTestId("form-error");
    expect(errors.map((e) => e.textContent)).toEqual(
      expect.arrayContaining([
        "Amount is required.",
        "Choose a category.",
        "Date is required.",
        "Description is required.",
      ]),
    );
    expect(within(dialog).getByLabelText("Amount")).toHaveAttribute("aria-invalid", "true");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("only offers categories matching the selected type", async () => {
    mockApi(listRoutes([]));
    renderApp("/transactions");
    await screen.findByTestId("empty-state");
    await userEvent.click(screen.getByRole("button", { name: "Add transaction" }));
    const dialog = await screen.findByRole("dialog");
    const category = within(dialog).getByLabelText("Category");
    const names = () => within(category).getAllByRole("option").map((o) => o.textContent);
    expect(names()).toEqual(["Select a category", "Groceries", "Rent"]);
    await userEvent.selectOptions(category, "Rent");
    await userEvent.selectOptions(within(dialog).getByLabelText("Type"), "income");
    expect(names()).toEqual(["Select a category", "Salary"]);
    expect(category).toHaveValue("");
  });

  it("creates a transaction, sending integer cents, and shows a toast", async () => {
    const { calls } = mockApi({
      ...listRoutes([]),
      "POST /api/transactions": () => ({ status: 201, body: makeTransaction({ id: 9 }) }),
    });
    renderApp("/transactions");
    await screen.findByTestId("empty-state");
    await userEvent.click(screen.getByRole("button", { name: "Add transaction" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Amount"), "12.50");
    await userEvent.selectOptions(within(dialog).getByLabelText("Category"), "Groceries");
    await userEvent.clear(within(dialog).getByLabelText("Date"));
    await userEvent.type(within(dialog).getByLabelText("Date"), "2026-03-04");
    await userEvent.type(within(dialog).getByLabelText("Description"), "  Lunch  ");
    await userEvent.type(within(dialog).getByLabelText("Notes"), "with team");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const post = calls.find((c) => c.method === "POST");
    expect(post?.body).toEqual({
      type: "expense",
      amountCents: 1250,
      categoryId: 1,
      date: "2026-03-04",
      description: "Lunch",
      notes: "with team",
    });
    expect(screen.getByTestId("toast")).toHaveTextContent("Transaction added.");
  });

  it("maps server validation details to field errors", async () => {
    mockApi({
      ...listRoutes([]),
      "POST /api/transactions": () => ({
        status: 400,
        body: {
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed.",
            details: [{ field: "categoryId", message: "category does not exist" }],
          },
        },
      }),
    });
    renderApp("/transactions");
    await screen.findByTestId("empty-state");
    await userEvent.click(screen.getByRole("button", { name: "Add transaction" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Amount"), "5");
    await userEvent.selectOptions(within(dialog).getByLabelText("Category"), "Groceries");
    await userEvent.type(within(dialog).getByLabelText("Description"), "x");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(dialog).getByTestId("form-error")).toHaveTextContent("Category does not exist"));
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("pre-fills the form when editing and PATCHes the changes", async () => {
    const { calls } = mockApi({
      ...listRoutes([makeTransaction({ id: 7, description: "Old", amountCents: 1999, notes: "n" })]),
      "PATCH /api/transactions/7": () => ({ body: makeTransaction({ id: 7 }) }),
    });
    renderApp("/transactions");
    const row = await screen.findByTestId("transaction-row");
    await userEvent.click(within(row).getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Amount")).toHaveValue("19.99");
    expect(within(dialog).getByLabelText("Description")).toHaveValue("Old");
    expect(within(dialog).getByLabelText("Notes")).toHaveValue("n");
    expect(within(dialog).getByLabelText("Category")).toHaveValue("1");
    await userEvent.clear(within(dialog).getByLabelText("Description"));
    await userEvent.type(within(dialog).getByLabelText("Description"), "New");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({ description: "New", amountCents: 1999 });
    expect(await screen.findByTestId("toast")).toHaveTextContent("Transaction updated.");
  });

  it("asks for confirmation before deleting", async () => {
    const { calls } = mockApi({
      ...listRoutes([makeTransaction({ id: 5, description: "Gym" })]),
      "DELETE /api/transactions/5": () => ({ status: 204 }),
    });
    renderApp("/transactions");
    const row = await screen.findByTestId("transaction-row");
    await userEvent.click(within(row).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await userEvent.click(within(row).getByRole("button", { name: "Delete" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
    expect(await screen.findByTestId("toast")).toHaveTextContent("Transaction deleted.");
  });

  it("exports the CSV with the current filters", async () => {
    const { calls } = mockApi({
      ...listRoutes([makeTransaction({ id: 1 })]),
      "GET /api/transactions/export.csv": () => ({ text: "id,date,type,category,description,amount,notes\n" }),
    });
    renderApp("/transactions");
    await screen.findAllByTestId("transaction-row");
    await userEvent.selectOptions(screen.getByTestId("filter-type"), "expense");
    await userEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(download.downloadBlob).toHaveBeenCalled());
    const exportCall = calls.find((c) => c.path === "/api/transactions/export.csv");
    expect(exportCall?.search.get("type")).toBe("expense");
    expect(exportCall?.search.has("page")).toBe(false);
  });
});
