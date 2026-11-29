import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { mockApi } from "../test/utils";
import { useToast } from "../hooks/useToast";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";
import { MonthPicker } from "./MonthPicker";
import { ProgressBar } from "./ProgressBar";
import { ToastProvider } from "./ToastProvider";

afterEach(() => vi.unstubAllGlobals());

function ToastDemo() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success("Saved it")}>ok</button>
      <button onClick={() => toast.error("Nope")}>bad</button>
    </>
  );
}

describe("ToastProvider", () => {
  it("shows one toast at a time and can dismiss it", async () => {
    render(
      <ToastProvider>
        <ToastDemo />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByText("ok"));
    expect(screen.getByTestId("toast")).toHaveTextContent("Saved it");
    await userEvent.click(screen.getByText("bad"));
    expect(screen.getAllByTestId("toast")).toHaveLength(1);
    expect(screen.getByTestId("toast")).toHaveTextContent("Nope");
    await userEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
  });

  it("auto-dismisses after a few seconds", () => {
    vi.useFakeTimers();
    try {
      render(
        <ToastProvider>
          <ToastDemo />
        </ToastProvider>,
      );
      act(() => screen.getByText("ok").click());
      expect(screen.getByTestId("toast")).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(5100);
      });
      expect(screen.queryByTestId("toast")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Modal", () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>open</button>
        {open && (
          <Modal title="Demo" onClose={() => setOpen(false)}>
            <input aria-label="first" />
            <button>last</button>
          </Modal>
        )}
      </>
    );
  }

  it("focuses the first field, traps Tab, closes on Escape and restores focus", async () => {
    render(<Harness />);
    const opener = screen.getByText("open");
    await userEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Demo" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByLabelText("first")).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByText("last")).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Close dialog" })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByText("last")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe("ConfirmDialog", () => {
  it("calls confirm and cancel handlers", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog title="Delete?" message="Sure?" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("disables actions while busy", () => {
    render(<ConfirmDialog title="Delete?" message="Sure?" busy onConfirm={() => undefined} onCancel={() => undefined} />);
    expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});

describe("MonthPicker", () => {
  it("exposes a month input and steps by month", async () => {
    const onChange = vi.fn();
    render(<MonthPicker value="2026-01" onChange={onChange} />);
    const input = screen.getByTestId("month-select");
    expect(input).toHaveAttribute("type", "month");
    expect(input).toHaveValue("2026-01");
    expect(screen.getByLabelText("Month")).toBe(input);
    await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(onChange).toHaveBeenLastCalledWith("2025-12");
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-02");
  });
});

describe("ProgressBar", () => {
  it("clamps the width and flags over-budget", () => {
    render(<ProgressBar percent={150} label="Rent" />);
    const bar = screen.getByRole("progressbar", { name: "Rent" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("data-over", "true");
    expect(bar).toHaveAttribute("aria-valuetext", expect.stringContaining("over budget"));
  });
});

describe("Navigation", () => {
  function setup(route: string) {
    mockApi({
      "GET /api/summary": () => ({
        body: { month: "2026-03", incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] },
      }),
      "GET /api/summary/trend": () => ({ body: [] }),
      "GET /api/categories": () => ({ body: [] }),
      "GET /api/transactions": () => ({ body: { data: [], page: 1, pageSize: 20, total: 0 } }),
      "GET /api/budgets": () => ({ body: [] }),
    });
    return render(
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>,
    );
  }

  it("links to all four pages and navigates between them", async () => {
    setup("/");
    const nav = screen.getByTestId("nav");
    for (const name of ["Dashboard", "Transactions", "Categories", "Budgets"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
      expect(nav).toContainElement(screen.getByRole("link", { name }));
    }
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    await userEvent.click(screen.getByRole("link", { name: "Transactions" }));
    expect(await screen.findByRole("heading", { name: "Transactions" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Budgets" }));
    expect(await screen.findByRole("heading", { name: "Budgets" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Categories" }));
    expect(await screen.findByRole("heading", { name: "Categories" })).toBeInTheDocument();
  });

  it("falls back to the dashboard for unknown routes", async () => {
    setup("/nope");
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });
});
