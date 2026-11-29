import { describe, expect, it } from 'vitest';
import { validateBudget, validateCategory, validateTransaction } from './validation';

const validTx = { type: 'expense' as const, amount: '10', categoryId: '1', date: '2026-03-01', description: 'Lunch', notes: '' };

describe('validateTransaction', () => {
  it('accepts a valid transaction', () => {
    expect(validateTransaction(validTx)).toEqual({});
  });
  it('reports each invalid field', () => {
    const errors = validateTransaction({ ...validTx, amount: '', categoryId: '', date: '', description: '   ' });
    expect(Object.keys(errors).sort()).toEqual(['amount', 'categoryId', 'date', 'description']);
  });
  it('enforces length limits', () => {
    expect(validateTransaction({ ...validTx, description: 'x'.repeat(121) }).description).toMatch(/120/);
    expect(validateTransaction({ ...validTx, notes: 'x'.repeat(501) }).notes).toMatch(/500/);
  });
  it('rejects impossible dates', () => {
    expect(validateTransaction({ ...validTx, date: '2026-02-31' }).date).toBeDefined();
  });
});

describe('validateCategory', () => {
  it('validates name and color', () => {
    expect(validateCategory({ name: 'Food', type: 'expense', color: '#AABBCC' })).toEqual({});
    expect(validateCategory({ name: ' ', type: 'expense', color: '#fff' })).toMatchObject({ name: expect.any(String), color: expect.any(String) });
    expect(validateCategory({ name: 'x'.repeat(41), type: 'income', color: '#aabbcc' }).name).toMatch(/40/);
  });
});

describe('validateBudget', () => {
  it('requires category and a positive limit', () => {
    expect(validateBudget({ categoryId: '', limit: '' })).toMatchObject({ categoryId: expect.any(String), limit: expect.stringContaining('Limit') });
    expect(validateBudget({ categoryId: '1', limit: '250.00' })).toEqual({});
  });
});
