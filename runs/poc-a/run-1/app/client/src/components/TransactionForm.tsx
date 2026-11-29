import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import { todayString } from '../lib/date';
import { centsToDecimal } from '../lib/money';
import { mapServerDetails, validateTransaction } from '../lib/validators';
import type { Errors, TransactionField, TransactionValues } from '../lib/validators';
import type { Category, Transaction } from '../types';
import { useToast } from './Toast';
import { Button, Field, FormBanner, inputClass } from './ui';

const FIELD_MAP: Record<string, TransactionField> = {
  type: 'type',
  amountCents: 'amount',
  categoryId: 'categoryId',
  date: 'date',
  description: 'description',
  notes: 'notes',
};

export function TransactionForm({
  categories,
  initial,
  onSaved,
  onCancel,
}: {
  categories: Category[];
  initial?: Transaction;
  onSaved: (tx: Transaction) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [values, setValues] = useState<TransactionValues>(() =>
    initial
      ? {
          type: initial.type,
          amount: centsToDecimal(initial.amountCents),
          categoryId: String(initial.categoryId),
          date: initial.date,
          description: initial.description,
          notes: initial.notes ?? '',
        }
      : {
          type: 'expense',
          amount: '',
          categoryId: '',
          date: todayString(),
          description: '',
          notes: '',
        },
  );
  const [errors, setErrors] = useState<Errors<TransactionField>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = categories.filter((c) => c.type === values.type);

  function set<K extends TransactionField>(key: K, value: TransactionValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function changeType(type: TransactionValues['type']) {
    setValues((v) => ({ ...v, type, categoryId: '' }));
    setErrors((e) => ({ ...e, categoryId: undefined }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    const { errors: found, cents } = validateTransaction(values);
    setErrors(found);
    if (Object.keys(found).length > 0 || cents === null) return;

    const payload = {
      type: values.type,
      amountCents: cents,
      categoryId: Number(values.categoryId),
      date: values.date,
      description: values.description.trim(),
      notes: values.notes.trim() === '' ? null : values.notes.trim(),
    };
    setSaving(true);
    try {
      const saved = initial
        ? await api.updateTransaction(initial.id, payload)
        : await api.createTransaction(payload);
      toast.success(initial ? 'Transaction updated' : 'Transaction added');
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        const { errors: mapped, rest } = mapServerDetails(err.details, FIELD_MAP);
        setErrors(mapped);
        setBanner(rest[0]?.message ?? (Object.keys(mapped).length ? 'Please fix the highlighted fields.' : err.message));
      } else {
        setBanner(errorMessage(err));
        toast.error(errorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormBanner message={banner} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" error={errors.type}>
          {(p) => (
            <select
              {...p}
              className={inputClass}
              value={values.type}
              onChange={(e) => changeType(e.target.value as TransactionValues['type'])}
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          )}
        </Field>
        <Field label="Amount" error={errors.amount} hint="For example 12.50">
          {(p) => (
            <input
              {...p}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className={inputClass}
              value={values.amount}
              onChange={(e) => set('amount', e.target.value)}
            />
          )}
        </Field>
        <Field label="Category" error={errors.categoryId}>
          {(p) => (
            <select
              {...p}
              className={inputClass}
              value={values.categoryId}
              onChange={(e) => set('categoryId', e.target.value)}
            >
              <option value="">Select a category</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Date" error={errors.date}>
          {(p) => (
            <input
              {...p}
              type="date"
              className={inputClass}
              value={values.date}
              onChange={(e) => set('date', e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field label="Description" error={errors.description}>
        {(p) => (
          <input
            {...p}
            type="text"
            autoComplete="off"
            className={inputClass}
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
          />
        )}
      </Field>
      <Field label="Notes" error={errors.notes} hint="Optional">
        {(p) => (
          <textarea
            {...p}
            rows={3}
            className={inputClass}
            value={values.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        )}
      </Field>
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
