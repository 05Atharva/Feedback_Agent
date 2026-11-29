import { ApiError } from '../api/client';
import { serverFieldErrors, validateBudget, validateCategory, validateTransaction } from './validation';

const validTx = {
  type: 'expense' as const,
  amount: '12.50',
  categoryId: '1',
  date: '2026-03-05',
  description: '  Coffee  ',
  notes: '',
};

describe('validateTransaction', () => {
  it('returns a normalized payload for valid input', () => {
    const { errors, value } = validateTransaction(validTx);
    expect(errors).toEqual({});
    expect(value).toEqual({
      type: 'expense',
      amountCents: 1250,
      categoryId: 1,
      date: '2026-03-05',
      description: 'Coffee',
      notes: null,
    });
  });

  it('reports every invalid field', () => {
    const { errors, value } = validateTransaction({
      ...validTx,
      amount: '0',
      categoryId: '',
      date: '2026-02-30',
      description: '   ',
      notes: 'x'.repeat(501),
    });
    expect(value).toBeUndefined();
    expect(Object.keys(errors).sort()).toEqual(['amount', 'categoryId', 'date', 'description', 'notes']);
  });

  it('rejects descriptions over 120 characters', () => {
    expect(validateTransaction({ ...validTx, description: 'a'.repeat(121) }).errors.description).toMatch(/120/);
  });
});

describe('validateCategory', () => {
  it('lower-cases the color and trims the name', () => {
    expect(validateCategory({ name: ' Food ', type: 'expense', color: '#AABBCC' }).value).toEqual({
      name: 'Food',
      type: 'expense',
      color: '#aabbcc',
    });
  });

  it('rejects empty/long names and bad colors', () => {
    const { errors } = validateCategory({ name: '', type: 'expense', color: '#fff' });
    expect(errors.name).toBeTruthy();
    expect(errors.color).toBeTruthy();
    expect(validateCategory({ name: 'x'.repeat(41), type: 'income', color: '#aabbcc' }).errors.name).toMatch(/40/);
  });
});

describe('validateBudget', () => {
  it('parses the limit into cents', () => {
    expect(validateBudget({ categoryId: '2', limit: '250' })).toMatchObject({ categoryId: 2, limitCents: 25000 });
  });

  it('words limit errors about the limit', () => {
    expect(validateBudget({ categoryId: '', limit: '' }).errors).toEqual({
      categoryId: 'Select a category',
      limit: 'Limit is required',
    });
  });
});

describe('serverFieldErrors', () => {
  it('maps API field names onto form fields', () => {
    const err = new ApiError(400, 'VALIDATION_ERROR', 'Invalid', [{ field: 'amountCents', message: 'must be a positive integer' }]);
    expect(serverFieldErrors(err, { amountCents: 'amount' })).toEqual({ amount: 'Must be a positive integer' });
  });

  it('maps conflicts onto the given field and ignores other errors', () => {
    expect(serverFieldErrors(new ApiError(409, 'CONFLICT', 'Name already exists'), {}, 'name')).toEqual({ name: 'Name already exists' });
    expect(serverFieldErrors(new Error('x'), { a: 'a' })).toEqual({});
  });
});
