import { useState, type FormEvent } from 'react';
import { api, ApiError, type Category, type Transaction, type TransactionType } from '../api';
import { todayIso } from '../lib/dates';
import { centsToInput, parseAmountToCents } from '../lib/money';
import {
  mapServerErrors,
  validateTransaction,
  type FieldErrors,
  type TransactionField,
  type TransactionFormValues,
} from '../lib/validation';
import { errorMessage } from '../hooks/useQuery';
import { FormField, inputBorder, inputClass } from './FormField';
import { useToast } from './Toast';
import { Button } from './ui';

interface Props {
  categories: Category[];
  transaction?: Transaction;
  onSaved: () => void;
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

export function TransactionForm({ categories, transaction, onSaved, onCancel }: Props) {
  const toast = useToast();
  const editing = Boolean(transaction);
  const [values, setValues] = useState<TransactionFormValues>({
    type: transaction?.type ?? 'expense',
    amount: transaction ? centsToInput(transaction.amountCents) : '',
    categoryId: transaction ? String(transaction.categoryId) : '',
    date: transaction?.date ?? todayIso(),
    description: transaction?.description ?? '',
    notes: transaction?.notes ?? '',
  });
  const [errors, setErrors] = useState<FieldErrors<TransactionField>>({});
  const [saving, setSaving] = useState(false);

  const options = categories.filter((c) => c.type === values.type);

  function set<K extends TransactionField>(key: K, value: TransactionFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function changeType(type: TransactionType) {
    setValues((v) => {
      const stillValid = categories.some((c) => String(c.id) === v.categoryId && c.type === type);
      return { ...v, type, categoryId: stillValid ? v.categoryId : '' };
    });
    setErrors((e) => ({ ...e, type: undefined, categoryId: undefined }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateTransaction(values);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;

    const notes = values.notes.trim();
    const input = {
      type: values.type,
      amountCents: parseAmountToCents(values.amount) ?? 0,
      categoryId: Number(values.categoryId),
      date: values.date,
      description: values.description.trim(),
      notes: notes === '' ? null : notes,
    };
    setSaving(true);
    try {
      if (transaction) await api.transactions.update(transaction.id, input);
      else await api.transactions.create(input);
      toast.success(editing ? 'Transaction updated' : 'Transaction added');
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped = mapServerErrors(err, FIELD_MAP);
        setErrors(mapped.errors);
        if (mapped.unmapped) toast.error(err.message);
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Type" error={errors.type}>
          {(p) => (
            <select
              {...p}
              value={values.type}
              onChange={(e) => changeType(e.target.value as TransactionType)}
              className={`${inputClass} ${inputBorder(Boolean(errors.type))}`}
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          )}
        </FormField>
        <FormField label="Amount" error={errors.amount} hint="Enter a decimal amount, e.g. 12.50">
          {(p) => (
            <input
              {...p}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={values.amount}
              onChange={(e) => set('amount', e.target.value)}
              className={`${inputClass} ${inputBorder(Boolean(errors.amount))}`}
            />
          )}
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Category"
          error={errors.categoryId}
          hint={options.length === 0 ? `No ${values.type} categories yet. Create one on the Categories page.` : undefined}
        >
          {(p) => (
            <select
              {...p}
              value={values.categoryId}
              onChange={(e) => set('categoryId', e.target.value)}
              className={`${inputClass} ${inputBorder(Boolean(errors.categoryId))}`}
            >
              <option value="">Select a category</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField label="Date" error={errors.date}>
          {(p) => (
            <input
              {...p}
              type="date"
              value={values.date}
              onChange={(e) => set('date', e.target.value)}
              className={`${inputClass} ${inputBorder(Boolean(errors.date))}`}
            />
          )}
        </FormField>
      </div>
      <FormField label="Description" error={errors.description}>
        {(p) => (
          <input
            {...p}
            type="text"
            maxLength={200}
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
            className={`${inputClass} ${inputBorder(Boolean(errors.description))}`}
          />
        )}
      </FormField>
      <FormField label="Notes" error={errors.notes}>
        {(p) => (
          <textarea
            {...p}
            rows={3}
            value={values.notes}
            onChange={(e) => set('notes', e.target.value)}
            className={`${inputClass} ${inputBorder(Boolean(errors.notes))}`}
          />
        )}
      </FormField>
      <div className="flex justify-end gap-3 pt-2">
        <Button onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          Save
        </Button>
      </div>
    </form>
  );
}
