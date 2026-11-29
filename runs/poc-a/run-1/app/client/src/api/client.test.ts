import { mockFetch } from '../test-utils';
import { ApiError, api, errorMessage, exportUrl, queryString } from './client';

describe('api client', () => {
  it('parses the standard error format into an ApiError', async () => {
    mockFetch(() => ({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: [{ field: 'amountCents', message: 'must be a positive integer' }],
        },
      },
    }));
    const err = await api.createTransaction({
      type: 'expense',
      amountCents: 0,
      categoryId: 1,
      date: '2026-01-01',
      description: 'x',
      notes: null,
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    const apiErr = err as ApiError;
    expect(apiErr.status).toBe(400);
    expect(apiErr.code).toBe('VALIDATION_ERROR');
    expect(apiErr.message).toBe('Invalid input');
    expect(apiErr.details).toEqual([{ field: 'amountCents', message: 'must be a positive integer' }]);
  });

  it('carries the server message for CATEGORY_IN_USE', async () => {
    mockFetch(() => ({
      status: 409,
      body: { error: { code: 'CATEGORY_IN_USE', message: "This category is used by 2 transactions." } },
    }));
    await expect(api.deleteCategory(3)).rejects.toMatchObject({
      code: 'CATEGORY_IN_USE',
      message: 'This category is used by 2 transactions.',
      details: [],
    });
  });

  it('falls back to a readable message for non-JSON error responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 })));
    await expect(api.listCategories()).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining('HTTP 502'),
    });
  });

  it('reports network failures in plain language', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(api.listCategories()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('handles 204 responses and sends JSON bodies', async () => {
    const fn = mockFetch(() => ({ status: 204 }));
    await expect(api.deleteBudget(4)).resolves.toBeUndefined();
    expect(fn).toHaveBeenCalledWith('/api/budgets/4', expect.objectContaining({ method: 'DELETE' }));

    const fn2 = mockFetch(() => ({ status: 201, body: { id: 1 } }));
    await api.createBudget({ categoryId: 2, month: '2026-03', limitCents: 5000 });
    const init = fn2.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ categoryId: 2, month: '2026-03', limitCents: 5000 }));
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it('uses relative URLs and drops empty query params', async () => {
    const fn = mockFetch(() => ({ body: { data: [], page: 1, pageSize: 20, total: 0 } }));
    await api.listTransactions({ q: ' coffee ', type: 'expense', categoryId: '', from: '', to: '2026-03-31', sort: '-date' }, 2);
    expect(fn.mock.calls[0]![0]).toBe(
      '/api/transactions?q=coffee&type=expense&to=2026-03-31&sort=-date&page=2&pageSize=20',
    );
  });

  it('builds the CSV export link from filters and sort without pagination', () => {
    expect(exportUrl({ q: '', type: 'income', categoryId: '3', from: '', to: '', sort: 'amount' })).toBe(
      '/api/transactions/export.csv?type=income&categoryId=3&sort=amount',
    );
    expect(queryString({ a: undefined, b: '', c: 0 })).toBe('?c=0');
    expect(queryString({})).toBe('');
  });

  it('extracts messages from unknown errors', () => {
    expect(errorMessage(new ApiError(500, 'INTERNAL_ERROR', 'Boom'))).toBe('Boom');
    expect(errorMessage(new Error('plain'))).toBe('plain');
    expect(errorMessage('weird')).toBe('Something went wrong. Please try again.');
  });
});
