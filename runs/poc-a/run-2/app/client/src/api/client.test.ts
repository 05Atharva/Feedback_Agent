import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, buildQuery, errorMessage } from "./client";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(status: number, body?: unknown) {
  const fn = vi.fn(async () =>
    status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("api client", () => {
  it("builds query strings and skips empty values", () => {
    expect(buildQuery({ a: 1, b: "", c: undefined, d: "x y" })).toBe("?a=1&d=x+y");
    expect(buildQuery({})).toBe("");
  });

  it("parses the server error envelope", async () => {
    stubFetch(400, { error: { code: "VALIDATION_ERROR", message: "Bad", details: [{ field: "name", message: "required" }] } });
    const err = await api.createCategory({ name: "", type: "expense", color: "#000000" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    const apiErr = err as ApiError;
    expect(apiErr.status).toBe(400);
    expect(apiErr.code).toBe("VALIDATION_ERROR");
    expect(apiErr.details).toEqual([{ field: "name", message: "required" }]);
    expect(errorMessage(err)).toBe("Bad");
  });

  it("falls back to a generic error for non-JSON failures", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("oops", { status: 500 })));
    await expect(api.listCategories()).rejects.toMatchObject({ status: 500, message: "Request failed (500)." });
  });

  it("reports network failures in plain language", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    await expect(api.getSummary("2026-03")).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage(null)).toMatch(/went wrong/);
  });

  it("handles 204 responses and sends JSON bodies", async () => {
    const fn = stubFetch(204);
    await expect(api.deleteBudget(3)).resolves.toBeUndefined();
    expect(fn).toHaveBeenCalledWith("/api/budgets/3", expect.objectContaining({ method: "DELETE" }));
    const post = stubFetch(201, { id: 1 });
    await api.createBudget({ categoryId: 1, month: "2026-03", limitCents: 500 });
    const init = post.mock.calls[0] as unknown as [string, RequestInit];
    expect(init[1].body).toBe(JSON.stringify({ categoryId: 1, month: "2026-03", limitCents: 500 }));
  });

  it("passes filters to list and export endpoints", async () => {
    const fn = stubFetch(200, { data: [], page: 1, pageSize: 20, total: 0 });
    await api.listTransactions({ type: "income", q: "rent", page: 2, pageSize: 20, sort: "-amount" });
    const url = (fn.mock.calls[0] as unknown as [string])[0];
    expect(url).toBe("/api/transactions?type=income&q=rent&sort=-amount&page=2&pageSize=20");
    const csv = vi.fn(async () => new Response("id,date", { status: 200 }));
    vi.stubGlobal("fetch", csv);
    const blob = await api.exportTransactionsCsv({ categoryId: 4, from: "2026-01-01" });
    expect(blob.size).toBe(7);
    expect((csv.mock.calls[0] as unknown as [string])[0]).toBe("/api/transactions/export.csv?categoryId=4&from=2026-01-01");
  });

  it("fetches trend with months", async () => {
    const fn = stubFetch(200, []);
    await api.getTrend("2026-03");
    expect((fn.mock.calls[0] as unknown as [string])[0]).toBe("/api/summary/trend?end=2026-03&months=6");
  });
});
