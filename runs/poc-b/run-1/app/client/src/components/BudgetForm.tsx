import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { BudgetWithProgress, Category } from '../api/types';
import { monthLabel } from '../lib/dates';
import { centsToInput, parseAmount } from '../lib/money';
import { errorMessage, mapServerErrors } from '../lib/serverErrors';
import { validateBudget, type BudgetField, type BudgetValues, type Errors } from '../lib/validation';
import { Button } from './Button';
import { Field, inputClass } from './Field';
import { MoneyInput } from './MoneyInput';
import { useToast } from './Toast';

interface Props {
  categories: Category[];
  month: string;
  budget?: BudgetWithProgress;
  onSaved: () => void;
  onCancel: () => void;
}

const SERVER_FIELDS: Record<string, BudgetField> = { categoryId: 'categoryId', month: 'month', limitCents: 'limit' };

export function BudgetForm({ categories, month, budget, onSaved, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<BudgetValues>({
    categoryId: budget ? String(budget.categoryId) : '',
    month,
    limit: budget ? centsToInput(budget.limitCents) : '',
  });
  const [errors, setErrors] = useState<Errors<BudgetField>>({});
  const [saving, setSaving] = useState(false);
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateBudget(values);
    setErrors(found);
    const limit = parseAmount(values.limit);
    if (Object.keys(found).length > 0 || !limit.ok) return;
    setSaving(true);
    try {
      if (budget) await api.updateBudget(budget.id, limit.cents);
      else await api.createBudget({ categoryId: Number(values.categoryId), month, limitCents: limit.cents });
      toast.success(budget ? 'Budget updated' : 'Budget added');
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
      <p className="text-sm text-slate-600">
        Budget for <strong className="font-semibold text-slate-900">{monthLabel(month)}</strong>
      </p>
      <Field label="Category" error={errors.categoryId}>
        <select
          className={inputClass}
          value={values.categoryId}
          disabled={!!budget}
          onChange={(e) => setValues({ ...values, categoryId: e.target.value })}
        >
          <option value="">Select an expense category</option>
          {expenseCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Limit" error={errors.limit}>
        <MoneyInput value={values.limit} onChange={(e) => setValues({ ...values, limit: e.target.value })} />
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
