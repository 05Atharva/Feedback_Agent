import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, json, mockFetch } from '../test/helpers';
import { ApiError, api, buildQuery, errorMessage } from './client';

afterEach(() => vi.unstubAllGlobals());

describe('api client', () => {
  it('builds queries skipping empty values', () => {
    expect(buildQuery({ a: 1, b: '', c: undefined, d: 'x y' })).toBe('?a=1&d=x+y');
    expect(buildQuery()).toBe('');
  });

  it('calls relative /api URLs with JSON bodies', async () => {
    const { calls, fn } = mockFetch({ 'POST /categories': json({ id: 1 }, 201) });
    await api.categories.create({ name: 'A', type: 'expense', color: '#000000' });
    expect(String(fn.mock.calls[0]![0])).toBe('/api/categories');
    expect(calls[0]!.body).toEqual({ name: 'A', type: 'expense', color: '#000000' });
  });

  it('returns undefined for 204', async () => {
    mockFetch({ 'DELETE /budgets/3': new Response(null, { status: 204 }) });
    await expect(api.budgets.remove(3)).resolves.toBeUndefined();
  });

  it('parses the server error body with field details', async () => {
    mockFetch({ 'POST /transactions': apiError(400, 'VALIDATION_ERROR', 'Invalid input', [{ field: 'amountCents', message: 'must be positive' }]) });
    const err = await api.transactions
      .create({ type: 'expense', amountCents: 0, categoryId: 1, date: '2026-01-01', description: 'x' })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    const e = err as ApiError;
    expect(e.status).toBe(400);
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe('Invalid input');
    expect(e.fieldErrors).toEqual({ amountCents: 'must be positive' });
  });

  it('falls back to a generic message on non-JSON errors', async () => {
    mockFetch({ 'GET /summary': new Response('boom', { status: 500 }) });
    await expect(api.summary.get('2026-03')).rejects.toThrow(/500/);
  });

  it('maps network failures to a friendly error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')));
    const err = (await api.summary.get('2026-03').catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe('NETWORK_ERROR');
    expect(errorMessage(err)).toMatch(/could not reach/i);
    expect(errorMessage('x')).toMatch(/something went wrong/i);
  });

  it('sends list filters as query params', async () => {
    const { calls } = mockFetch({ 'GET /transactions': { data: [], page: 2, pageSize: 20, total: 0 } });
    await api.transactions.list({ q: ' tea ', type: 'income', categoryId: 3, from: '2026-01-01', to: '', sort: '-amount' }, 2);
    const q = calls[0]!.query;
    expect(q.get('q')).toBe('tea');
    expect(q.get('type')).toBe('income');
    expect(q.get('categoryId')).toBe('3');
    expect(q.get('to')).toBeNull();
    expect(q.get('page')).toBe('2');
    expect(q.get('pageSize')).toBe('20');
  });
});
