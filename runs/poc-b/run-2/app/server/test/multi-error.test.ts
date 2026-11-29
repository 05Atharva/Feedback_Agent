import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { makeApp, mkCategory, mkTx } from './helpers';

const fields = (body: { error: { details: { field: string }[] } }) =>
  body.error.details.map((d) => d.field).sort();

describe('validation reports every invalid field', () => {
  it('POST transactions: missing category and bad date together', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/transactions')
      .send({ type: 'expense', amountCents: 100, categoryId: 99, date: '2026-02-30', description: 'x' });
    expect(res.status).toBe(400);
    expect(fields(res.body)).toEqual(['categoryId', 'date']);
  });

  it('POST transactions: category checked even when type is invalid', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/transactions')
      .send({ type: 'bogus', amountCents: 0, categoryId: 99, date: '2026-01-01', description: 'x' });
    expect(res.status).toBe(400);
    expect(fields(res.body)).toEqual(['amountCents', 'categoryId', 'type']);
  });

  it('POST transactions: type mismatch reported with other errors', async () => {
    const { app } = makeApp();
    const inc = await mkCategory(app, { name: 'Pay', type: 'income' });
    const res = await request(app)
      .post('/api/transactions')
      .send({ type: 'expense', amountCents: 100, categoryId: inc.id, date: 'nope', description: 'x' });
    expect(res.status).toBe(400);
    expect(fields(res.body)).toEqual(['categoryId', 'date']);
  });

  it('PATCH transactions: missing category and bad amount together', async () => {
    const { app } = makeApp();
    const cat = await mkCategory(app);
    const tx = await mkTx(app, cat.id);
    const res = await request(app).patch(`/api/transactions/${tx.id}`).send({ categoryId: 999, amountCents: -5 });
    expect(res.status).toBe(400);
    expect(fields(res.body)).toEqual(['amountCents', 'categoryId']);
  });

  it('POST budgets: income category and bad month/limit together', async () => {
    const { app } = makeApp();
    const inc = await mkCategory(app, { name: 'Pay', type: 'income' });
    const res = await request(app)
      .post('/api/budgets')
      .send({ categoryId: inc.id, month: '2026-13', limitCents: 0 });
    expect(res.status).toBe(400);
    expect(fields(res.body)).toEqual(['categoryId', 'limitCents', 'month']);
  });

  it('POST budgets: unknown category and bad month together', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/budgets')
      .send({ categoryId: 99, month: 'x', limitCents: 100 });
    expect(res.status).toBe(400);
    expect(fields(res.body)).toEqual(['categoryId', 'month']);
  });

  it('PATCH categories: type change reported with other field errors', async () => {
    const { app } = makeApp();
    const cat = await mkCategory(app);
    const res = await request(app)
      .patch(`/api/categories/${cat.id}`)
      .send({ type: 'income', color: 'red' });
    expect(res.status).toBe(400);
    expect(fields(res.body)).toEqual(['color', 'type']);
  });
});

describe('conflict messages use the right article', () => {
  it('expense and income', async () => {
    const { app } = makeApp();
    await mkCategory(app, { name: 'Food' });
    await mkCategory(app, { name: 'Salary', type: 'income' });
    const e = await request(app).post('/api/categories').send({ name: 'food', type: 'expense', color: '#22c55e' });
    expect(e.status).toBe(409);
    expect(e.body.error.message).toBe('An expense category named "food" already exists');
    const i = await request(app).post('/api/categories').send({ name: 'salary', type: 'income', color: '#22c55e' });
    expect(i.body.error.message).toBe('An income category named "salary" already exists');
  });
});
