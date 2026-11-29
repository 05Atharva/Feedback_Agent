import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, buildQuery, request, requestBlob } from './client';
import { api } from './index';
import { errorBody, mockApi } from '../test/utils';

afterEach(() => vi.unstubAllGlobals());

describe('buildQuery', () => {
  it('skips empty values and encodes the rest', () => {
    expect(buildQuery({ a: 'x y', b: undefined, c: '', d: 0 })).toBe('?a=x+y&d=0');
    expect(buildQuery()).toBe('');
  });
});

describe('request', () => {
  it('sends JSON bodies and parses JSON responses', async () => {
    const fetchMock = mockApi({ 'POST /api/categories': (_u: URL, init: RequestInit | undefined) => ({ status: 201, body: JSON.parse(String(init?.body)) }) });
    const out = await request<{ name: string }>('/api/categories', { method: 'POST', body: { name: 'Food' } });
    expect(out).toEqual({ name: 'Food' });
    const init = fetchMock.mock.calls[0]![1]!;
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('returns undefined for 204', async () => {
    mockApi({ 'DELETE /api/categories/1': () => ({ status: 204 }) });
    await expect(api.categories.remove(1)).resolves.toBeUndefined();
  });

  it('throws ApiError carrying code, message and details from the envelope', async () => {
    mockApi({
      'POST /api/transactions': () => ({
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'Invalid input', [{ field: 'amountCents', message: 'must be a positive integer' }]),
      }),
    });
    const err = await api.transactions
      .create({ type: 'expense', amountCents: 0, categoryId: 1, date: '2026-01-01', description: 'x', notes: null })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    const apiErr = err as ApiError;
    expect(apiErr.status).toBe(400);
    expect(apiErr.code).toBe('VALIDATION_ERROR');
    expect(apiErr.message).toBe('Invalid input');
    expect(apiErr.details).toEqual([{ field: 'amountCents', message: 'must be a positive integer' }]);
  });

  it('falls back to a readable message for non-JSON errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>oops</html>', { status: 502 })));
    await expect(request('/api/health')).rejects.toMatchObject({ code: 'UNKNOWN', status: 502, message: expect.stringContaining('502') });
  });

  it('maps network failures to NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('failed'))));
    await expect(request('/api/health')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('builds list URLs with filters and drops paging for CSV export', async () => {
    const fetchMock = mockApi({
      'GET /api/transactions': { data: [], page: 1, pageSize: 20, total: 0 },
      'GET /api/transactions/export.csv': () => ({ body: 'id' }),
    });
    await api.transactions.list({ type: 'income', q: 'pay', page: 2, pageSize: 20, sort: '-date' });
    expect(String(fetchMock.mock.calls[0]![0])).toBe('/api/transactions?type=income&q=pay&page=2&pageSize=20&sort=-date');
    await requestBlob('/api/transactions/export.csv');
    await api.transactions.exportCsv({ type: 'income', page: 3, pageSize: 20 });
    expect(String(fetchMock.mock.calls[2]![0])).toBe('/api/transactions/export.csv?type=income');
  });
});
