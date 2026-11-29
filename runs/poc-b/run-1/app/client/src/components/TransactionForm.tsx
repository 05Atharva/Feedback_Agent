import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Category, CategoryType, Transaction } from '../api/types';
import { todayISO } from '../lib/dates';
import { centsToInput, parseAmount } from '../lib/money';
import { errorMessage, mapServerErrors } from '../lib/serverErrors';
import { validateTransaction, type Errors, type TransactionField, type TransactionValues } from '../lib/validation';
import { Button } from './Button';
import { Field, inputClass } from './Field';
import { MoneyInput } from './MoneyInput';
import { useToast } from './Toast';

interface Props {
  categories: Category[];
  transaction?: Transaction;
  onSaved: () => void;
  onCancel: () => void;
}

const SERVER_FIELDS: Record<string, TransactionField> = {
  type: 'type',
  amountCents: 'amount',
  categoryId: 'categoryId',
  date: 'date',
  description: 'description',
  notes: 'notes',
};

export function TransactionForm({ categories, transaction, onSaved, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<TransactionValues>(() => ({
    type: transaction?.type ?? 'expense',
    amount: transaction ? centsToInput(transaction.amountCents) : '',
    categoryId: transaction ? String(transaction.categoryId) : '',
    date: transaction?.date ?? todayISO(),
    description: transaction?.description ?? '',
    notes: transaction?.notes ?? '',
  }));
  const [errors, setErrors] = useState<Errors<TransactionField>>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends TransactionField>(key: K, value: TransactionValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const available = categories.filter((c) => c.type === values.type);

  const changeType = (type: CategoryType) => {
    setValues((v) => {
      const keep = categories.find((c) => String(c.id) === v.categoryId)?.type === type;
      return { ...v, type, categoryId: keep ? v.categoryId : '' };
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateTransaction(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const amount = parseAmount(values.amount);
    if (!amount.ok || values.type === '') return;
    const payload = {
      type: values.type,
      amountCents: amount.cents,
      categoryId: Number(values.categoryId),
      date: values.date,
      description: values.description.trim(),
      notes: values.notes.trim() === '' ? null : values.notes,
    };
    setSaving(true);
    try {
      if (transaction) await api.updateTransaction(transaction.id, payload);
      else await api.createTransaction(payload);
      toast.success(transaction ? 'Transaction updated' : 'Transaction added');
      onSaved();
    } catch (err) {
      setErrors(mapServerErrors(err, SERVER_FIELDS));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" error={errors.type}>
          <select className={inputClass} value={values.type} onChange={(e) => changeType(e.target.value as CategoryType)}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </Field>
        <Field label="Amount" error={errors.amount}>
          <MoneyInput value={values.amount} onChange={(e) => set('amount', e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category" error={errors.categoryId}>
          <select className={inputClass} value={values.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            <option value="">Select a category</option>
            {available.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date" error={errors.date}>
          <input type="date" className={inputClass} value={values.date} onChange={(e) => set('date', e.target.value)} />
        </Field>
      </div>
      <Field label="Description" error={errors.description}>
        <input
          type="text"
          className={inputClass}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Field>
      <Field label="Notes" error={errors.notes} hint="Optional">
        <textarea className={inputClass} rows={3} value={values.notes} onChange={(e) => set('notes', e.target.value)} />
      </Field>
      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Save
        </Button>
      </div>
    </form>
  );
}
