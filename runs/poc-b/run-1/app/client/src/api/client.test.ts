import { ApiError, api, parseError, transactionQueryString } from './client';
import { json, mockApi } from '../test/helpers';

describe('parseError', () => {
  it('parses the error envelope with details', async () => {
    const res = json(
      { error: { code: 'VALIDATION_ERROR', message: 'Bad input', details: [{ field: 'amountCents', message: 'must be positive' }] } },
      400,
    );
    const err = await parseError(res);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.message).toBe('Bad input');
    expect(err.fieldMessage('amountCents')).toBe('must be positive');
    expect(err.fieldMessage('other')).toBeUndefined();
  });
  it('falls back for non-JSON bodies', async () => {
    const err = await parseError(new Response('oops', { status: 500 }));
    expect(err.code).toBe('UNKNOWN');
    expect(err.message).toMatch(/server had a problem/i);
    const err404 = await parseError(new Response('', { status: 404 }));
    expect(err404.message).toBe('Request failed (404).');
  });
  it('ignores malformed details', async () => {
    const err = await parseError(json({ error: { code: 'X', message: 'm', details: [1, { field: 'a' }] } }, 400));
    expect(err.details).toEqual([]);
  });
});

describe('api', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends JSON and returns parsed bodies', async () => {
    const { calls } = mockApi({ 'POST /api/categories': () => ({ status: 201, body: { id: 1 } }) });
    const created = await api.createCategory({ name: 'A', type: 'expense', color: '#000000' });
    expect(created).toEqual({ id: 1 });
    expect(calls[0]).toMatchObject({ method: 'POST', body: { name: 'A', type: 'expense', color: '#000000' } });
  });
  it('returns undefined for 204', async () => {
    mockApi({ 'DELETE /api/categories/4': () => ({ status: 204 }) });
    await expect(api.deleteCategory(4)).resolves.toBeUndefined();
  });
  it('throws ApiError for failures', async () => {
    mockApi({
      'DELETE /api/categories/4': () => ({
        status: 409,
        body: { error: { code: 'CATEGORY_IN_USE', message: 'Category is in use' } },
      }),
    });
    await expect(api.deleteCategory(4)).rejects.toMatchObject({
      code: 'CATEGORY_IN_USE',
      status: 409,
      message: 'Category is in use',
    });
  });
  it('reports network failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')));
    await expect(api.summary('2026-03')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
  it('builds query strings and export URL', () => {
    expect(transactionQueryString({ type: 'expense', q: ' lunch ', page: 2, from: '' })).toBe(
      '?type=expense&q=lunch&page=2',
    );
    expect(api.exportUrl({ type: 'income', page: 3, pageSize: 20, sort: '-date' })).toBe(
      '/api/transactions/export.csv?type=income&sort=-date',
    );
  });
});
