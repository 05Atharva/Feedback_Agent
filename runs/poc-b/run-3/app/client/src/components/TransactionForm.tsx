import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage } from '../api/client';
import type { Category, Transaction, TransactionInput } from '../api/types';
import { todayISO } from '../lib/dates';
import { centsToInput } from '../lib/money';
import { serverFieldErrors, validateTransaction } from '../lib/validation';
import type { FieldErrors, TransactionField, TransactionFormValues } from '../lib/validation';
import { Button } from './Button';
import { SelectField, TextAreaField, TextField } from './fields';
import { useToast } from './Toast';

interface Props {
  categories: Category[];
  initial?: Transaction;
  onSubmit: (input: TransactionInput) => Promise<void>;
  onCancel: () => void;
}

const FIELD_MAP: Record<string, TransactionField> = {
  type: 'type',
  amountCents: 'amount',
  categoryId: 'categoryId',
  date: 'date',
  description: 'description',
  notes: 'notes',
};

export function TransactionForm({ categories, initial, onSubmit, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<TransactionFormValues>(() => ({
    type: initial?.type ?? 'expense',
    amount: initial ? centsToInput(initial.amountCents) : '',
    categoryId: initial ? String(initial.categoryId) : '',
    date: initial?.date ?? todayISO(),
    description: initial?.description ?? '',
    notes: initial?.notes ?? '',
  }));
  const [errors, setErrors] = useState<FieldErrors<TransactionField>>({});
  const [submitting, setSubmitting] = useState(false);

  const options = useMemo(() => categories.filter((c) => c.type === values.type), [categories, values.type]);

  const set = <K extends TransactionField>(key: K, value: TransactionFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const result = validateTransaction(values);
    if (!result.value) {
      setErrors(result.errors);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(result.value);
    } catch (err) {
      setErrors(serverFieldErrors(err, FIELD_MAP));
      toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Type"
          value={values.type}
          error={errors.type}
          onChange={(e) => {
            const type = e.target.value as TransactionFormValues['type'];
            setValues((v) => {
              const stillValid = categories.some((c) => String(c.id) === v.categoryId && c.type === type);
              return { ...v, type, categoryId: stillValid ? v.categoryId : '' };
            });
            setErrors((er) => ({ ...er, type: undefined, categoryId: undefined }));
          }}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </SelectField>
        <TextField
          label="Amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={values.amount}
          error={errors.amount}
          onChange={(e) => set('amount', e.target.value)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Category"
          value={values.categoryId}
          error={errors.categoryId}
          hint={options.length === 0 ? `No ${values.type} categories yet. Create one on the Categories page first.` : undefined}
          onChange={(e) => set('categoryId', e.target.value)}
        >
          <option value="">Select a category</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <TextField label="Date" type="date" value={values.date} error={errors.date} onChange={(e) => set('date', e.target.value)} />
      </div>
      <TextField
        label="Description"
        autoComplete="off"
        maxLength={200}
        value={values.description}
        error={errors.description}
        onChange={(e) => set('description', e.target.value)}
      />
      <TextAreaField label="Notes" rows={3} value={values.notes} error={errors.notes} onChange={(e) => set('notes', e.target.value)} />
      <div className="flex justify-end gap-3 pt-2">
        <Button onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          Save
        </Button>
      </div>
    </form>
  );
}
