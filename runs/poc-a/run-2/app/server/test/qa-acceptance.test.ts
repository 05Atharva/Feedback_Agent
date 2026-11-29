import { describe, expect, it } from 'vitest';
import { createCategory, createTransaction, makeContext } from './helpers.js';

function codeOf(res: { body: { error?: { code?: string } } }) {
  return res.body.error?.code;
}
function fields(res: { body: { error?: { details?: { field: string }[] } } }) {
  return (res.body.error?.details ?? []).map((d) => d.field);
}

describe('QA: categories', () => {
  it('trims names, enforces 1-40 length after trim, lower-cases color', async () => {
    const ctx = makeContext();
    const ok = await ctx.api.post('/api/categories').send({ name: '  Food  ', type: 'expense', color: '#ABCDEF' });
    expect(ok.status).toBe(201);
    expect(ok.body.name).toBe('Food');
    expect(ok.body.color).toBe('#abcdef');
    const blank = await ctx.api.post('/api/categories').send({ name: '   ', type: 'expense', color: '#abcdef' });
    expect(blank.status).toBe(400);
    expect(fields(blank)).toContain('name');
    const l40 = await ctx.api.post('/api/categories').send({ name: 'a'.repeat(40), type: 'expense', color: '#abcdef' });
    expect(l40.status).toBe(201);
    const l41 = await ctx.api.post('/api/categories').send({ name: 'b'.repeat(41), type: 'expense', color: '#abcdef' });
    expect(l41.status).toBe(400);
    const padded = await ctx.api.post('/api/categories').send({ name: ` ${'c'.repeat(40)} `, type: 'expense', color: '#abcdef' });
    expect(padded.status).toBe(201);
  });

  it('reports every invalid field in details', async () => {
    const ctx = makeContext();
    const res = await ctx.api.post('/api/categories').send({ name: '', type: 'x', color: 'red' });
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('VALIDATION_ERROR');
    expect(fields(res).sort()).toEqual(['color', 'name', 'type']);
    for (const c of ['#fff', '#12345g', 'abcdef', '#1234567']) {
      const r = await ctx.api.post('/api/categories').send({ name: 'z' + c, type: 'expense', color: c });
      expect(r.status).toBe(400);
    }
  });

  it('uniqueness is case-insensitive per type only', async () => {
    const ctx = makeContext();
    await createCategory(ctx, 'Misc', 'expense');
    const dup = await ctx.api.post('/api/categories').send({ name: ' mISC ', type: 'expense', color: '#000000' });
    expect(dup.status).toBe(409);
    expect(codeOf(dup)).toBe('CONFLICT');
    const other = await ctx.api.post('/api/categories').send({ name: 'misc', type: 'income', color: '#000000' });
    expect(other.status).toBe(201);
  });

  it('PATCH: same type ok, different type 400 with details.type, rename conflict 409, self-rename case ok', async () => {
    const ctx = makeContext();
    const a = await createCategory(ctx, 'Alpha', 'expense');
    await createCategory(ctx, 'Beta', 'expense');
    const same = await ctx.api.patch(`/api/categories/${a.id}`).send({ type: 'expense', color: '#AA0000' });
    expect(same.status).toBe(200);
    expect(same.body.color).toBe('#aa0000');
    const diff = await ctx.api.patch(`/api/categories/${a.id}`).send({ type: 'income' });
    expect(diff.status).toBe(400);
    expect(fields(diff)).toContain('type');
    const conflict = await ctx.api.patch(`/api/categories/${a.id}`).send({ name: 'BETA' });
    expect(conflict.status).toBe(409);
    const self = await ctx.api.patch(`/api/categories/${a.id}`).send({ name: 'ALPHA' });
    expect(self.status).toBe(200);
    expect(self.body.name).toBe('ALPHA');
    const bad = await ctx.api.patch(`/api/categories/${a.id}`).send({ name: ' ' });
    expect(bad.status).toBe(400);
    const missing = await ctx.api.patch('/api/categories/9999').send({ name: 'x' });
    expect(missing.status).toBe(404);
  });

  it('list sorts case-insensitively and filters by type; invalid type 400', async () => {
    const ctx = makeContext();
    await createCategory(ctx, 'banana', 'expense');
    await createCategory(ctx, 'Apple', 'expense');
    await createCategory(ctx, 'cherry', 'expense');
    await createCategory(ctx, 'Salary', 'income');
    const all = await ctx.api.get('/api/categories');
    expect(all.body.map((c: { name: string }) => c.name)).toEqual(['Apple', 'banana', 'cherry', 'Salary']);
    const inc = await ctx.api.get('/api/categories?type=income');
    expect(inc.body).toHaveLength(1);
    expect((await ctx.api.get('/api/categories?type=bogus')).status).toBe(400);
  });

  it('DELETE: 204 no body, 404, CATEGORY_IN_USE for transaction and budget-only references', async () => {
    const ctx = makeContext();
    const c1 = await createCategory(ctx, 'WithTx');
    await createTransaction(ctx, c1.id);
    const r1 = await ctx.api.delete(`/api/categories/${c1.id}`);
    expect(r1.status).toBe(409);
    expect(codeOf(r1)).toBe('CATEGORY_IN_USE');
    const c2 = await createCategory(ctx, 'WithBudget');
    const b = await ctx.api.post('/api/budgets').send({ categoryId: c2.id, month: '2026-03', limitCents: 5000 });
    expect(b.status).toBe(201);
    const r2 = await ctx.api.delete(`/api/categories/${c2.id}`);
    expect(r2.status).toBe(409);
    expect(codeOf(r2)).toBe('CATEGORY_IN_USE');
    await ctx.api.delete(`/api/budgets/${b.body.id}`);
    const r3 = await ctx.api.delete(`/api/categories/${c2.id}`);
    expect(r3.status).toBe(204);
    expect(r3.text).toBe('');
    expect((await ctx.api.delete(`/api/categories/${c2.id}`)).status).toBe(404);
  });
});

describe('QA: routing and errors', () => {
  it('non-numeric / odd ids are 404 NOT_FOUND', async () => {
    const ctx = makeContext();
    for (const p of ['/api/categories/abc', '/api/transactions/abc', '/api/transactions/1.5', '/api/transactions/-1', '/api/transactions/0', '/api/budgets/xyz']) {
      for (const m of ['get', 'delete'] as const) {
        if (m === 'get' && p.startsWith('/api/budgets')) continue;
        const r = await ctx.api[m](p);
        expect(r.status, `${m} ${p}`).toBe(404);
        expect(codeOf(r)).toBe('NOT_FOUND');
      }
    }
    expect((await ctx.api.patch('/api/budgets/xyz').send({ limitCents: 5 })).status).toBe(404);
    expect((await ctx.api.patch('/api/transactions/xyz').send({})).status).toBe(404);
  });

  it('unknown /api routes 404 in the error format; health ok', async () => {
    const ctx = makeContext();
    const r = await ctx.api.get('/api/nope');
    expect(r.status).toBe(404);
    expect(codeOf(r)).toBe('NOT_FOUND');
    expect((await ctx.api.post('/api/nope/deeper').send({})).status).toBe(404);
    const h = await ctx.api.get('/api/health');
    expect(h.status).toBe(200);
    expect(h.body).toEqual({ status: 'ok' });
  });

  it('malformed JSON is 400 VALIDATION_ERROR with details and no stack', async () => {
    const ctx = makeContext();
    const r = await ctx.api.post('/api/categories').set('Content-Type', 'application/json').send('{"name":');
    expect(r.status).toBe(400);
    expect(codeOf(r)).toBe('VALIDATION_ERROR');
    expect(r.body.error.details.length).toBeGreaterThan(0);
    expect(r.text).not.toMatch(/at .*\.js|node_modules/);
    const arr = await ctx.api.post('/api/transactions').send([1, 2]);
    expect(arr.status).toBe(400);
  });
});

describe('QA: transactions', () => {
  async function setup() {
    const ctx = makeContext();
    const exp = await createCategory(ctx, 'Food', 'expense');
    const inc = await createCategory(ctx, 'Pay', 'income');
    return { ctx, exp, inc };
  }
  const base = (categoryId: number, extra: Record<string, unknown> = {}) => ({
    type: 'expense', amountCents: 100, categoryId, date: '2026-03-10', description: 'x', ...extra,
  });

  it('amount boundaries', async () => {
    const { ctx, exp } = await setup();
    const cases: [unknown, number][] = [
      [0, 400], [1, 201], [100000000, 201], [100000001, 400], [12.5, 400], ['100', 400], [-5, 400], [null, 400], [1e9, 400],
    ];
    for (const [v, status] of cases) {
      const r = await ctx.api.post('/api/transactions').send(base(exp.id, { amountCents: v }));
      expect(r.status, `amount ${String(v)}`).toBe(status);
      if (status === 400) expect(fields(r)).toContain('amountCents');
    }
    const missing = await ctx.api.post('/api/transactions').send({ ...base(exp.id), amountCents: undefined });
    expect(fields(missing)).toContain('amountCents');
  });

  it('description trimming/length, notes length, defaults', async () => {
    const { ctx, exp } = await setup();
    const t = await ctx.api.post('/api/transactions').send(base(exp.id, { description: `  ${'d'.repeat(120)}  ` }));
    expect(t.status).toBe(201);
    expect(t.body.description).toHaveLength(120);
    expect(t.body.notes).toBeNull();
    expect((await ctx.api.post('/api/transactions').send(base(exp.id, { description: 'd'.repeat(121) }))).status).toBe(400);
    expect((await ctx.api.post('/api/transactions').send(base(exp.id, { description: '   ' }))).status).toBe(400);
    expect((await ctx.api.post('/api/transactions').send(base(exp.id, { notes: 'n'.repeat(500) }))).status).toBe(201);
    const longNote = await ctx.api.post('/api/transactions').send(base(exp.id, { notes: 'n'.repeat(501) }));
    expect(longNote.status).toBe(400);
    expect(fields(longNote)).toContain('notes');
    const nullNote = await ctx.api.post('/api/transactions').send(base(exp.id, { notes: null }));
    expect(nullNote.status).toBe(201);
    expect(nullNote.body.notes).toBeNull();
  });

  it('dates must be valid calendar dates', async () => {
    const { ctx, exp } = await setup();
    for (const d of ['2026-02-30', '2026-13-01', '2026-00-10', '2026-04-31', '2025-02-29', '26-01-01', '2026-1-1', 'tomorrow', '']) {
      const r = await ctx.api.post('/api/transactions').send(base(exp.id, { date: d }));
      expect(r.status, d).toBe(400);
      expect(fields(r)).toContain('date');
    }
    expect((await ctx.api.post('/api/transactions').send(base(exp.id, { date: '2024-02-29' }))).status).toBe(201);
  });

  it('category rules: missing, mismatched, nonexistent', async () => {
    const { ctx, exp, inc } = await setup();
    const mismatch = await ctx.api.post('/api/transactions').send(base(inc.id));
    expect(mismatch.status).toBe(400);
    expect(fields(mismatch)).toContain('categoryId');
    const ghost = await ctx.api.post('/api/transactions').send(base(99999));
    expect(ghost.status).toBe(400);
    expect(fields(ghost)).toContain('categoryId');
    const str = await ctx.api.post('/api/transactions').send(base(exp.id, { categoryId: String(exp.id) }));
    expect(str.status).toBe(400);
    const bad = await ctx.api.post('/api/transactions').send({});
    expect(fields(bad).sort()).toEqual(['amountCents', 'categoryId', 'date', 'description', 'type']);
  });

  it('PATCH validates the resulting record', async () => {
    const { ctx, exp, inc } = await setup();
    const t = await createTransaction(ctx, exp.id);
    const typeOnly = await ctx.api.patch(`/api/transactions/${t.id}`).send({ type: 'income' });
    expect(typeOnly.status).toBe(400);
    expect(fields(typeOnly)).toContain('categoryId');
    const both = await ctx.api.patch(`/api/transactions/${t.id}`).send({ type: 'income', categoryId: inc.id });
    expect(both.status).toBe(200);
    expect(both.body.type).toBe('income');
    const catOnly = await ctx.api.patch(`/api/transactions/${t.id}`).send({ categoryId: exp.id });
    expect(catOnly.status).toBe(400);
    const amt = await ctx.api.patch(`/api/transactions/${t.id}`).send({ amountCents: 0 });
    expect(amt.status).toBe(400);
    const empty = await ctx.api.patch(`/api/transactions/${t.id}`).send({});
    expect(empty.status).toBe(200);
    const notes = await ctx.api.patch(`/api/transactions/${t.id}`).send({ notes: 'hi' });
    expect(notes.body.notes).toBe('hi');
    const clear = await ctx.api.patch(`/api/transactions/${t.id}`).send({ notes: null });
    expect(clear.body.notes).toBeNull();
    expect((await ctx.api.patch('/api/transactions/12345').send({ notes: 'x' })).status).toBe(404);
    const ro = await ctx.api.patch(`/api/transactions/${t.id}`).send({ id: 999, createdAt: 'x', description: ' trimmed ' });
    expect(ro.body.id).toBe(t.id);
    expect(ro.body.description).toBe('trimmed');
  });

  it('list: sort ties by id desc, pagination, total, beyond end', async () => {
    const { ctx, exp } = await setup();
    const ids: number[] = [];
    for (let i = 0; i < 25; i++) ids.push((await createTransaction(ctx, exp.id, { date: '2026-03-01', amountCents: 500 })).id);
    for (const sort of ['date', '-date', 'amount', '-amount']) {
      const r = await ctx.api.get(`/api/transactions?sort=${sort}&pageSize=100`);
      expect(r.body.data.map((t: { id: number }) => t.id), sort).toEqual([...ids].reverse());
    }
    const def = await ctx.api.get('/api/transactions');
    expect(def.body).toMatchObject({ page: 1, pageSize: 20, total: 25 });
    expect(def.body.data).toHaveLength(20);
    const p2 = await ctx.api.get('/api/transactions?page=2');
    expect(p2.body.data).toHaveLength(5);
    const p9 = await ctx.api.get('/api/transactions?page=9');
    expect(p9.status).toBe(200);
    expect(p9.body).toMatchObject({ data: [], total: 25, page: 9 });
  });

  it('list: sort ordering by date and amount', async () => {
    const { ctx, exp } = await setup();
    await createTransaction(ctx, exp.id, { date: '2026-01-05', amountCents: 300 });
    await createTransaction(ctx, exp.id, { date: '2026-03-05', amountCents: 100 });
    await createTransaction(ctx, exp.id, { date: '2026-02-05', amountCents: 200 });
    const q = async (s: string) => (await ctx.api.get(`/api/transactions?sort=${s}`)).body.data.map((t: { amountCents: number }) => t.amountCents);
    expect(await q('date')).toEqual([300, 200, 100]);
    expect(await q('-date')).toEqual([100, 200, 300]);
    expect(await q('amount')).toEqual([100, 200, 300]);
    expect(await q('-amount')).toEqual([300, 200, 100]);
  });

  it('list: invalid queries are 400', async () => {
    const { ctx } = await setup();
    const bad = [
      'type=transfer', 'categoryId=abc', 'categoryId=1.5', 'from=2026-02-30', 'to=nope', 'from=2026-03-02&to=2026-03-01',
      'sort=amountx', 'sort=id', 'page=0', 'page=-1', 'page=x', 'pageSize=0', 'pageSize=101', 'pageSize=1.5',
      'minAmount=-1', 'minAmount=abc', 'maxAmount=1.5', 'minAmount=500&maxAmount=100',
    ];
    for (const qs of bad) {
      const r = await ctx.api.get(`/api/transactions?${qs}`);
      expect(r.status, qs).toBe(400);
      expect(codeOf(r)).toBe('VALIDATION_ERROR');
      expect(r.body.error.details.length).toBeGreaterThan(0);
    }
    expect((await ctx.api.get('/api/transactions?pageSize=100')).status).toBe(200);
    expect((await ctx.api.get('/api/transactions?pageSize=1')).status).toBe(200);
    expect((await ctx.api.get('/api/transactions?from=2026-03-01&to=2026-03-01')).status).toBe(200);
  });

  it('list: filters, inclusive bounds, q on description OR notes (case-insensitive)', async () => {
    const { ctx, exp, inc } = await setup();
    await createTransaction(ctx, exp.id, { date: '2026-03-01', amountCents: 100, description: 'Coffee beans' });
    await createTransaction(ctx, exp.id, { date: '2026-03-15', amountCents: 500, description: 'Lunch', notes: 'with COFFEE' });
    await createTransaction(ctx, exp.id, { date: '2026-03-31', amountCents: 900, description: 'Rent' });
    await createTransaction(ctx, inc.id, { type: 'income', date: '2026-03-20', amountCents: 5000, description: 'Salary' });
    const total = async (qs: string) => (await ctx.api.get(`/api/transactions?${qs}`)).body.total;
    expect(await total('q=coffee')).toBe(2);
    expect(await total('q=COFFEE')).toBe(2);
    expect(await total('q=nomatch')).toBe(0);
    expect(await total('from=2026-03-15&to=2026-03-31')).toBe(3);
    expect(await total('from=2026-03-01&to=2026-03-01')).toBe(1);
    expect(await total('minAmount=500&maxAmount=900')).toBe(2);
    expect(await total('type=income')).toBe(1);
    expect(await total(`categoryId=${exp.id}`)).toBe(3);
    expect(await total(`type=income&categoryId=${exp.id}`)).toBe(0);
    expect(await total('q=%25')).toBe(0); // literal % must not act as wildcard
    expect(await total('q=_')).toBe(0);
  });

  it('GET/DELETE by id', async () => {
    const { ctx, exp } = await setup();
    const t = await createTransaction(ctx, exp.id);
    expect((await ctx.api.get(`/api/transactions/${t.id}`)).body.id).toBe(t.id);
    const d = await ctx.api.delete(`/api/transactions/${t.id}`);
    expect(d.status).toBe(204);
    expect((await ctx.api.get(`/api/transactions/${t.id}`)).status).toBe(404);
    expect((await ctx.api.delete(`/api/transactions/${t.id}`)).status).toBe(404);
  });
});

describe('QA: CSV export', () => {
  it('header, quoting, amount format, sort and filters', async () => {
    const ctx = makeContext();
    const exp = await createCategory(ctx, 'Food, "Fun"', 'expense');
    await createTransaction(ctx, exp.id, { date: '2026-03-01', amountCents: 1250, description: 'a,b', notes: 'line1\nline2' });
    await createTransaction(ctx, exp.id, { date: '2026-03-02', amountCents: 5, description: 'say "hi"' });
    await createTransaction(ctx, exp.id, { date: '2026-04-02', amountCents: 100000000, description: 'big' });
    const r = await ctx.api.get('/api/transactions/export.csv?sort=date&to=2026-03-31');
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/^text\/csv/);
    const text = r.text;
    expect(text.split(/\r?\n/)[0]).toBe('id,date,type,category,description,amount,notes');
    expect(text).toContain('"Food, ""Fun"""');
    expect(text).toContain('"a,b"');
    expect(text).toContain('"line1\nline2"');
    expect(text).toContain('"say ""hi"""');
    expect(text).toContain(',12.50,');
    expect(text).toContain(',0.05,');
    expect(text).not.toContain('big');
    expect(text.indexOf('2026-03-01')).toBeLessThan(text.indexOf('2026-03-02'));
    const all = await ctx.api.get('/api/transactions/export.csv');
    expect(all.text).toContain('1000000.00');
    const bad = await ctx.api.get('/api/transactions/export.csv?from=bad');
    expect(bad.status).toBe(400);
    const empty = await ctx.api.get('/api/transactions/export.csv?q=zzz');
    expect(empty.status).toBe(200);
    expect(empty.text.trim()).toBe('id,date,type,category,description,amount,notes');
  });

  it('exports more than 100 rows (no pagination)', async () => {
    const ctx = makeContext();
    const c = await createCategory(ctx, 'Many');
    for (let i = 0; i < 105; i++) await createTransaction(ctx, c.id, { description: `n${i}` });
    const r = await ctx.api.get('/api/transactions/export.csv');
    expect(r.text.trim().split(/\r?\n/)).toHaveLength(106);
  });
});

describe('QA: budgets', () => {
  it('validation, duplicate, income category, patch, delete', async () => {
    const ctx = makeContext();
    const exp = await createCategory(ctx, 'Food');
    const inc = await createCategory(ctx, 'Pay', 'income');
    const post = (b: Record<string, unknown>) => ctx.api.post('/api/budgets').send(b);
    const incRes = await post({ categoryId: inc.id, month: '2026-03', limitCents: 100 });
    expect(incRes.status).toBe(400);
    expect(fields(incRes)).toContain('categoryId');
    expect((await post({ categoryId: 9999, month: '2026-03', limitCents: 100 })).status).toBe(400);
    for (const m of ['2026-00', '2026-13', '2026-3', '202603', 'x']) {
      const r = await post({ categoryId: exp.id, month: m, limitCents: 100 });
      expect(r.status, m).toBe(400);
      expect(fields(r)).toContain('month');
    }
    for (const [v, s] of [[0, 400], [1, 201], [100000001, 400], [1.5, 400], ['5', 400]] as const) {
      const r = await post({ categoryId: exp.id, month: `2026-0${s === 201 ? 1 : 2}`, limitCents: v });
      expect(r.status, String(v)).toBe(s);
    }
    const dup = await post({ categoryId: exp.id, month: '2026-01', limitCents: 50 });
    expect(dup.status).toBe(409);
    expect(codeOf(dup)).toBe('CONFLICT');
    const b = (await post({ categoryId: exp.id, month: '2026-05', limitCents: 50 })).body;
    const p = await ctx.api.patch(`/api/budgets/${b.id}`).send({ limitCents: 75 });
    expect(p.status).toBe(200);
    expect(p.body.limitCents).toBe(75);
    expect((await ctx.api.patch(`/api/budgets/${b.id}`).send({ limitCents: 0 })).status).toBe(400);
    expect((await ctx.api.patch(`/api/budgets/${b.id}`).send({})).status).toBe(400);
    expect((await ctx.api.patch('/api/budgets/9999').send({ limitCents: 5 })).status).toBe(404);
    expect((await ctx.api.delete(`/api/budgets/${b.id}`)).status).toBe(204);
    expect((await ctx.api.delete(`/api/budgets/${b.id}`)).status).toBe(404);
  });

  it('progress: spent only counts expenses in the month, over-budget, month validation', async () => {
    const ctx = makeContext();
    const food = await createCategory(ctx, 'Food');
    const art = await createCategory(ctx, 'Art');
    const pay = await createCategory(ctx, 'Pay', 'income');
    await ctx.api.post('/api/budgets').send({ categoryId: food.id, month: '2026-03', limitCents: 30000 });
    await ctx.api.post('/api/budgets').send({ categoryId: art.id, month: '2026-03', limitCents: 1000 });
    await ctx.api.post('/api/budgets').send({ categoryId: art.id, month: '2026-04', limitCents: 1000 });
    await createTransaction(ctx, food.id, { date: '2026-03-01', amountCents: 10000 });
    await createTransaction(ctx, food.id, { date: '2026-03-31', amountCents: 1 });
    await createTransaction(ctx, food.id, { date: '2026-04-01', amountCents: 9999 });
    await createTransaction(ctx, food.id, { date: '2026-02-28', amountCents: 9999 });
    await createTransaction(ctx, pay.id, { type: 'income', date: '2026-03-02', amountCents: 9999 });
    await createTransaction(ctx, art.id, { date: '2026-03-02', amountCents: 1500 });
    const r = await ctx.api.get('/api/budgets?month=2026-03');
    expect(r.status).toBe(200);
    expect(r.body.map((b: { categoryName: string }) => b.categoryName)).toEqual(['Art', 'Food']);
    const [artB, foodB] = r.body;
    expect(artB).toMatchObject({ spentCents: 1500, remainingCents: -500, percentUsed: 150, categoryColor: '#22c55e' });
    expect(foodB).toMatchObject({ spentCents: 10001, remainingCents: 19999, percentUsed: 33.3 });
    const apr = await ctx.api.get('/api/budgets?month=2026-04');
    expect(apr.body[0]).toMatchObject({ spentCents: 0, percentUsed: 0 });
    for (const q of ['', '?month=', '?month=2026-13', '?month=2026-00', '?month=foo']) {
      expect((await ctx.api.get(`/api/budgets${q}`)).status, q).toBe(400);
    }
  });

  it('percentUsed rounds to one decimal (66.67 -> 66.7)', async () => {
    const ctx = makeContext();
    const c = await createCategory(ctx, 'Food');
    await ctx.api.post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 3 });
    await createTransaction(ctx, c.id, { amountCents: 2 });
    const r = await ctx.api.get('/api/budgets?month=2026-03');
    expect(r.body[0].percentUsed).toBe(66.7);
  });
});

describe('QA: summary', () => {
  it('totals, byCategory ordering/expense-only, budgets mirror', async () => {
    const ctx = makeContext();
    const a = await createCategory(ctx, 'Zed');
    const b = await createCategory(ctx, 'Alpha');
    const c = await createCategory(ctx, 'Big');
    const unused = await createCategory(ctx, 'Unused');
    const pay = await createCategory(ctx, 'Pay', 'income');
    await createTransaction(ctx, a.id, { date: '2026-03-02', amountCents: 500 });
    await createTransaction(ctx, b.id, { date: '2026-03-02', amountCents: 500 });
    await createTransaction(ctx, c.id, { date: '2026-03-31', amountCents: 9000 });
    await createTransaction(ctx, c.id, { date: '2026-04-01', amountCents: 9000 });
    await createTransaction(ctx, pay.id, { type: 'income', date: '2026-03-10', amountCents: 20000 });
    await ctx.api.post('/api/budgets').send({ categoryId: unused.id, month: '2026-03', limitCents: 100 });
    await ctx.api.post('/api/budgets').send({ categoryId: a.id, month: '2026-03', limitCents: 1000 });
    const r = await ctx.api.get('/api/summary?month=2026-03');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ month: '2026-03', incomeCents: 20000, expenseCents: 10000, netCents: 10000 });
    expect(r.body.byCategory.map((x: { name: string }) => x.name)).toEqual(['Big', 'Alpha', 'Zed']);
    expect(r.body.byCategory[0]).toEqual({ categoryId: c.id, name: 'Big', color: '#22c55e', totalCents: 9000 });
    const bl = (await ctx.api.get('/api/budgets?month=2026-03')).body;
    expect(r.body.budgets.map((x: { budgetId: number }) => x.budgetId)).toEqual(bl.map((x: { id: number }) => x.id));
    expect(r.body.budgets[0]).toEqual({
      budgetId: bl[0].id, categoryId: bl[0].categoryId, limitCents: bl[0].limitCents, spentCents: bl[0].spentCents, percentUsed: bl[0].percentUsed,
    });
  });

  it('empty month is all zeros; month validation', async () => {
    const ctx = makeContext();
    const r = await ctx.api.get('/api/summary?month=2030-01');
    expect(r.body).toEqual({ month: '2030-01', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] });
    for (const q of ['', '?month=2026-13', '?month=2026-00', '?month=2026-1']) {
      expect((await ctx.api.get(`/api/summary${q}`)).status, q).toBe(400);
    }
  });

  it('negative net', async () => {
    const ctx = makeContext();
    const c = await createCategory(ctx, 'Food');
    await createTransaction(ctx, c.id, { amountCents: 700 });
    expect((await ctx.api.get('/api/summary?month=2026-03')).body.netCents).toBe(-700);
  });

  it('trend: zero-fill, oldest first, year rollover, bounds, default 6', async () => {
    const ctx = makeContext();
    const c = await createCategory(ctx, 'Food');
    const pay = await createCategory(ctx, 'Pay', 'income');
    await createTransaction(ctx, c.id, { date: '2025-12-31', amountCents: 300 });
    await createTransaction(ctx, pay.id, { type: 'income', date: '2026-02-01', amountCents: 900 });
    const r = await ctx.api.get('/api/summary/trend?end=2026-02&months=3');
    expect(r.status).toBe(200);
    expect(r.body).toEqual([
      { month: '2025-12', incomeCents: 0, expenseCents: 300 },
      { month: '2026-01', incomeCents: 0, expenseCents: 0 },
      { month: '2026-02', incomeCents: 900, expenseCents: 0 },
    ]);
    const def = await ctx.api.get('/api/summary/trend?end=2026-02');
    expect(def.body).toHaveLength(6);
    expect(def.body[0].month).toBe('2025-09');
    expect(def.body[5].month).toBe('2026-02');
    expect((await ctx.api.get('/api/summary/trend?end=2026-02&months=1')).body).toHaveLength(1);
    const m24 = await ctx.api.get('/api/summary/trend?end=2026-02&months=24');
    expect(m24.body).toHaveLength(24);
    expect(m24.body[0].month).toBe('2024-03');
    for (const q of ['months=0', 'months=25', 'months=-1', 'months=1.5', 'months=abc']) {
      expect((await ctx.api.get(`/api/summary/trend?end=2026-02&${q}`)).status, q).toBe(400);
    }
    for (const q of ['', '?months=3', '?end=2026-13', '?end=2026-00']) {
      expect((await ctx.api.get(`/api/summary/trend${q}`)).status, q).toBe(400);
    }
  });
});

describe('QA: foreign keys', () => {
  it('foreign keys are enforced at the database level', () => {
    const ctx = makeContext();
    const fk = ctx.db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
    expect(fk.foreign_keys).toBe(1);
  });
});
