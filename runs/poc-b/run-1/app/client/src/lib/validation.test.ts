import { validateBudget, validateCategory, validateTransaction, type TransactionValues } from './validation';

const valid: TransactionValues = {
  type: 'expense',
  amount: '12.50',
  categoryId: '1',
  date: '2026-03-07',
  description: 'Lunch',
  notes: '',
};

describe('validateTransaction', () => {
  it('accepts a valid transaction', () => {
    expect(validateTransaction(valid)).toEqual({});
  });
  it('flags every invalid field', () => {
    const errors = validateTransaction({
      type: '',
      amount: '0',
      categoryId: '',
      date: '2026-02-30',
      description: '  ',
      notes: 'x'.repeat(501),
    });
    expect(Object.keys(errors).sort()).toEqual(['amount', 'categoryId', 'date', 'description', 'notes', 'type']);
  });
  it('enforces description length and amount bounds', () => {
    expect(validateTransaction({ ...valid, description: 'a'.repeat(121) }).description).toMatch(/120/);
    expect(validateTransaction({ ...valid, amount: '1000000.01' }).amount).toBeDefined();
    expect(validateTransaction({ ...valid, date: '' }).date).toBe('Date is required');
  });
});

describe('validateCategory', () => {
  it('validates name and color', () => {
    expect(validateCategory({ name: 'Food', type: 'expense', color: '#AABBCC' })).toEqual({});
    expect(validateCategory({ name: '', type: 'expense', color: '#fff' })).toMatchObject({
      name: expect.any(String),
      color: expect.any(String),
    });
    expect(validateCategory({ name: 'x'.repeat(41), type: 'income', color: '#000000' }).name).toMatch(/40/);
  });
});

describe('validateBudget', () => {
  it('requires category, month and limit', () => {
    expect(validateBudget({ categoryId: '1', month: '2026-03', limit: '100' })).toEqual({});
    expect(Object.keys(validateBudget({ categoryId: '', month: '2026-13', limit: '' })).sort()).toEqual([
      'categoryId',
      'limit',
      'month',
    ]);
  });
});
