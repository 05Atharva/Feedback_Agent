import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeBudget, makeCategory, mockApi, renderApp } from "../test/utils";
import { currentMonth } from "../lib/dates";

afterEach(() => vi.unstubAllGlobals());

const categories = [
  makeCategory({ id: 1, name: "Groceries", type: "expense", color: "#22c55e" }),
  makeCategory({ id: 3, name: "Salary", type: "income", color: "#0ea5e9" }),
];

describe("CategoriesPage", () => {
  it("lists categories grouped by type and filters them", async () => {
    mockApi({ "GET /api/categories": () => ({ body: categories }) });
    renderApp("/categories");
    const rows = await screen.findAllByTestId("category-row");
    expect(rows).toHaveLength(2);
    expect(screen.getByRole("heading", { name: /Expense categories/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Income" }));
    expect(screen.getAllByTestId("category-row")).toHaveLength(1);
    expect(screen.getByText("Salary")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    mockApi({ "GET /api/categories": () => ({ body: [] }) });
    renderApp("/categories");
    expect(await screen.findByTestId("empty-state")).toBeInTheDocument();
  });

  it("shows the server message when deleting a category that is in use", async () => {
    const { calls } = mockApi({
      "GET /api/categories": () => ({ body: categories }),
      "DELETE /api/categories/1": () => ({
        status: 409,
        body: { error: { code: "CATEGORY_IN_USE", message: "Category is used by 3 transactions and cannot be deleted." } },
      }),
    });
    renderApp("/categories");
    const rows = await screen.findAllByTestId("category-row");
    await userEvent.click(within(rows[0]).getByRole("button", { name: "Delete" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    expect(await screen.findByTestId("toast")).toHaveTextContent("Category is used by 3 transactions and cannot be deleted.");
    expect(calls.filter((c) => c.method === "DELETE")).toHaveLength(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("category-row")).toHaveLength(2);
  });

  it("creates a category and validates the name", async () => {
    const { calls } = mockApi({
      "GET /api/categories": () => ({ body: categories }),
      "POST /api/categories": () => ({ status: 201, body: categories[0] }),
    });
    renderApp("/categories");
    await screen.findAllByTestId("category-row");
    await userEvent.click(screen.getByRole("button", { name: "Add category" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByTestId("form-error")).toHaveTextContent("Name is required.");
    await userEvent.type(within(dialog).getByLabelText("Name"), " Travel ");
    await userEvent.selectOptions(within(dialog).getByLabelText("Type"), "income");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ name: "Travel", type: "income", color: "#4f46e5" });
    expect(await screen.findByTestId("toast")).toHaveTextContent("Category added.");
  });

  it("disables the type field when editing and shows duplicate-name conflicts", async () => {
    mockApi({
      "GET /api/categories": () => ({ body: categories }),
      "PATCH /api/categories/1": () => ({
        status: 409,
        body: { error: { code: "CONFLICT", message: "A category with that name already exists." } },
      }),
    });
    renderApp("/categories");
    const rows = await screen.findAllByTestId("category-row");
    await userEvent.click(within(rows[0]).getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Type")).toBeDisabled();
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Groceries");
    expect(within(dialog).getByLabelText("Color")).toHaveValue("#22c55e");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(dialog).getByTestId("form-error")).toHaveTextContent("already exists"));
    // The conflict is shown once, at the field, not again as a toast.
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
    expect(screen.getAllByText(/already exists/)).toHaveLength(1);
  });

  it("uses a toast for errors that do not map to a field", async () => {
    mockApi({
      "GET /api/categories": () => ({ body: categories }),
      "POST /api/categories": () => ({ status: 500, body: { error: { code: "INTERNAL_ERROR", message: "Unexpected server error." } } }),
    });
    renderApp("/categories");
    await screen.findAllByTestId("category-row");
    await userEvent.click(screen.getByRole("button", { name: "Add category" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Name"), "Pets");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await screen.findByTestId("toast")).toHaveTextContent("Unexpected server error.");
    expect(within(dialog).queryByTestId("form-error")).not.toBeInTheDocument();
  });
});

describe("BudgetsPage", () => {
  const budgets = [
    makeBudget({ id: 1, categoryId: 1, categoryName: "Groceries", limitCents: 50000, spentCents: 12500 }),
    makeBudget({ id: 2, categoryId: 2, categoryName: "Dining", categoryColor: "#ef4444", limitCents: 20000, spentCents: 25000 }),
  ];

  it("lists budgets with limit, spent, remaining, progress and an over-budget warning", async () => {
    const { calls } = mockApi({
      "GET /api/budgets": () => ({ body: budgets }),
      "GET /api/categories": () => ({ body: categories }),
    });
    renderApp("/budgets");
    const rows = await screen.findAllByTestId("budget-row");
    expect(rows).toHaveLength(2);
    expect(screen.getByTestId("month-select")).toHaveValue(currentMonth());
    expect(calls.find((c) => c.path === "/api/budgets")?.search.get("month")).toBe(currentMonth());

    expect(within(rows[0]).getByText("$500.00")).toBeInTheDocument();
    expect(within(rows[0]).getByText("$125.00")).toBeInTheDocument();
    expect(within(rows[0]).getByText("$375.00")).toBeInTheDocument();
    expect(within(rows[0]).getByText("25% used")).toBeInTheDocument();
    expect(within(rows[0]).queryByText("Over budget")).not.toBeInTheDocument();

    expect(within(rows[1]).getByText("Over budget")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Over by")).toBeInTheDocument();
    expect(within(rows[1]).getByText("$50.00")).toBeInTheDocument();
    expect(within(rows[1]).getByRole("progressbar")).toHaveAttribute("data-over", "true");
  });

  it("shows an empty state for a month without budgets", async () => {
    mockApi({ "GET /api/budgets": () => ({ body: [] }), "GET /api/categories": () => ({ body: categories }) });
    renderApp("/budgets");
    expect(await screen.findByTestId("empty-state")).toBeInTheDocument();
  });

  it("creates a budget from expense categories only", async () => {
    const { calls } = mockApi({
      "GET /api/budgets": () => ({ body: [] }),
      "GET /api/categories": () => ({ body: categories.filter((c) => c.type === "expense") }),
      "POST /api/budgets": () => ({ status: 201, body: { id: 5 } }),
    });
    renderApp("/budgets");
    await screen.findByTestId("empty-state");
    await userEvent.click(screen.getByRole("button", { name: "Add budget" }));
    const dialog = await screen.findByRole("dialog");
    expect(calls.some((c) => c.path === "/api/categories" && c.search.get("type") === "expense")).toBe(true);
    const options = within(within(dialog).getByLabelText("Category")).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Select a category", "Groceries"]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getAllByTestId("form-error")).toHaveLength(2);
    await userEvent.selectOptions(within(dialog).getByLabelText("Category"), "Groceries");
    await userEvent.type(within(dialog).getByLabelText("Limit"), "300.5");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ categoryId: 1, month: currentMonth(), limitCents: 30050 });
    expect(await screen.findByTestId("toast")).toHaveTextContent("Budget added.");
  });

  it("shows a duplicate budget once, at the Category field", async () => {
    mockApi({
      "GET /api/budgets": () => ({ body: [] }),
      "GET /api/categories": () => ({ body: categories.filter((c) => c.type === "expense") }),
      "POST /api/budgets": () => ({
        status: 409,
        body: { error: { code: "CONFLICT", message: "A budget for this category and month already exists." } },
      }),
    });
    renderApp("/budgets");
    await screen.findByTestId("empty-state");
    await userEvent.click(screen.getByRole("button", { name: "Add budget" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.selectOptions(within(dialog).getByLabelText("Category"), "Groceries");
    await userEvent.type(within(dialog).getByLabelText("Limit"), "10");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(dialog).getByTestId("form-error")).toHaveTextContent("already exists"));
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
  });

  it("edits a limit and deletes with confirmation", async () => {
    const { calls } = mockApi({
      "GET /api/budgets": () => ({ body: budgets }),
      "GET /api/categories": () => ({ body: categories }),
      "PATCH /api/budgets/1": () => ({ body: { id: 1 } }),
      "DELETE /api/budgets/2": () => ({ status: 204 }),
    });
    renderApp("/budgets");
    const rows = await screen.findAllByTestId("budget-row");
    await userEvent.click(within(rows[0]).getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Category")).toBeDisabled();
    const limit = within(dialog).getByLabelText("Limit");
    expect(limit).toHaveValue("500.00");
    await userEvent.clear(limit);
    await userEvent.type(limit, "650");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ limitCents: 65000 }));

    const again = await screen.findAllByTestId("budget-row");
    await userEvent.click(within(again[1]).getByRole("button", { name: "Delete" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
    expect(await screen.findByTestId("toast")).toHaveTextContent("Budget deleted.");
  });
});
