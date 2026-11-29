import { api, ApiError, buildQuery, errorMessage, exportUrl, transactionQuery } from './client';

function mockFetch(response: Partial<Response>) {
  const fn = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('api client', () => {
  it('parses the structured error body into an ApiError', async () => {
    mockFetch({
      ok: false,
      status: 400,
      json: async () => ({
        error: { code: 'VALIDATION_ERROR', message: 'Bad input', details: [{ field: 'amountCents', message: 'must be positive' }] },
      }),
    });
    const err = await api
      .createTransaction({ type: 'expense', amountCents: 0, categoryId: 1, date: '2026-01-01', description: 'x' })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Bad input',
      details: [{ field: 'amountCents', message: 'must be positive' }],
    });
  });

  it('surfaces CATEGORY_IN_USE with the server message', async () => {
    mockFetch({
      ok: false,
      status: 409,
      json: async () => ({ error: { code: 'CATEGORY_IN_USE', message: 'Category is used by 3 transactions' } }),
    });
    await expect(api.deleteCategory(5)).rejects.toMatchObject({
      code: 'CATEGORY_IN_USE',
      message: 'Category is used by 3 transactions',
      details: [],
    });
  });

  it('falls back to a generic message for non-JSON error bodies', async () => {
    mockFetch({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    });
    await expect(api.categories()).rejects.toMatchObject({
      status: 502,
      code: 'UNKNOWN_ERROR',
      message: expect.stringContaining('502'),
    });
  });

  it('turns network failures into a friendly ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api.summary('2026-03')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });

  it('returns undefined for 204 and sends JSON bodies to relative URLs', async () => {
    const fn = mockFetch({ ok: true, status: 204 });
    await expect(api.deleteTransaction(7)).resolves.toBeUndefined();
    expect(fn).toHaveBeenCalledWith('/api/transactions/7', expect.objectContaining({ method: 'DELETE' }));

    const fn2 = mockFetch({ ok: true, status: 201, json: async () => ({ id: 1 }) });
    await api.createCategory({ name: 'Food', type: 'expense', color: '#aabbcc' });
    const [url, init] = fn2.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/categories');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ name: 'Food', type: 'expense', color: '#aabbcc' });
  });
});

describe('query building', () => {
  it('skips empty values and encodes the rest', () => {
    expect(buildQuery({ a: '', b: undefined, c: 'x y', d: 2 })).toBe('?c=x+y&d=2');
    expect(buildQuery({})).toBe('');
  });

  it('shares filters between list and export, without paging for export', () => {
    const f = {
      q: ' lunch ',
      type: 'expense' as const,
      categoryId: '4',
      from: '2026-01-01',
      to: '2026-01-31',
      sort: '-amount' as const,
      page: 2,
      pageSize: 20,
    };
    expect(transactionQuery(f)).toBe('?q=lunch&type=expense&categoryId=4&from=2026-01-01&to=2026-01-31&sort=-amount&page=2&pageSize=20');
    expect(exportUrl(f)).toBe('/api/transactions/export.csv?q=lunch&type=expense&categoryId=4&from=2026-01-01&to=2026-01-31&sort=-amount');
    expect(exportUrl({})).toBe('/api/transactions/export.csv');
  });
});

describe('errorMessage', () => {
  it('uses Error messages and falls back otherwise', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage('weird')).toMatch(/something went wrong/i);
  });
});
