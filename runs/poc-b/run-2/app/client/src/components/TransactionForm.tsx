import { useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import { centsToInput, parseAmount, todayISO } from '../lib/format';
import { validateTransaction, type FormErrors, type TransactionField, type TransactionFormValues } from '../lib/validation';
import type { Category, Transaction, TxType } from '../types';
import { Field } from './Field';
import { Spinner } from './states';
import { useToast } from './Toast';

interface Props {
  categories: Category[];
  initial?: Transaction;
  onSaved: (tx: Transaction) => void;
  onCancel: () => void;
}

const SERVER_FIELD: Record<string, TransactionField> = {
  type: 'type',
  amountCents: 'amount',
  categoryId: 'categoryId',
  date: 'date',
  description: 'description',
  notes: 'notes',
};

export function TransactionForm({ categories, initial, onSaved, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<TransactionFormValues>({
    type: initial?.type ?? 'expense',
    amount: initial ? centsToInput(initial.amountCents) : '',
    categoryId: initial ? String(initial.categoryId) : '',
    date: initial?.date ?? todayISO(),
    description: initial?.description ?? '',
    notes: initial?.notes ?? '',
  });
  const [errors, setErrors] = useState<FormErrors<TransactionField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends TransactionField>(key: K, value: TransactionFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const options = categories.filter((c) => c.type === values.type);

  function changeType(type: TxType) {
    setValues((v) => {
      const stillValid = categories.some((c) => String(c.id) === v.categoryId && c.type === type);
      return { ...v, type, categoryId: stillValid ? v.categoryId : '' };
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const found = validateTransaction(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    const parsed = parseAmount(values.amount);
    if (!parsed.ok) return;
    const body = {
      type: values.type,
      amountCents: parsed.cents,
      categoryId: Number(values.categoryId),
      date: values.date,
      description: values.description.trim(),
      notes: values.notes.trim() === '' ? null : values.notes,
    };
    setSaving(true);
    try {
      const saved = initial ? await api.transactions.update(initial.id, body) : await api.transactions.create(body);
      toast.success(initial ? 'Transaction updated' : 'Transaction added');
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        const mapped: FormErrors<TransactionField> = {};
        for (const [field, message] of Object.entries(err.fieldErrors)) {
          const key = SERVER_FIELD[field];
          if (key) mapped[key] = message;
        }
        setErrors(mapped);
        if (Object.keys(mapped).length === 0) setFormError(err.message);
      } else {
        setFormError(errorMessage(err));
      }
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800">
          {formError}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" error={errors.type}>
          <select className="input" value={values.type} onChange={(e) => changeType(e.target.value as TxType)}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </Field>
        <Field label="Amount" error={errors.amount} hint="e.g. 12.50">
          <input
            className="input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={values.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
        </Field>
        <Field label="Category" error={errors.categoryId}>
          <select className="input" value={values.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            <option value="">Select a category</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date" error={errors.date}>
          <input className="input" type="date" value={values.date} onChange={(e) => set('date', e.target.value)} />
        </Field>
      </div>
      <Field label="Description" error={errors.description}>
        <input className="input" type="text" maxLength={200} value={values.description} onChange={(e) => set('description', e.target.value)} />
      </Field>
      <Field label="Notes" error={errors.notes}>
        <textarea className="input min-h-[80px]" rows={3} value={values.notes} onChange={(e) => set('notes', e.target.value)} />
      </Field>
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Spinner className="h-4 w-4" />}
          Save
        </button>
      </div>
    </form>
  );
}
