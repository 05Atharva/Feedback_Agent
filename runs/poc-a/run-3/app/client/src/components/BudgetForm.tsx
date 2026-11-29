import { useState, type FormEvent } from 'react';
import { api, ApiError, type BudgetWithProgress, type Category } from '../api';
import { errorMessage } from '../hooks/useQuery';
import { centsToInput, parseAmountToCents } from '../lib/money';
import { mapServerErrors, validateBudget, type BudgetField, type BudgetFormValues, type FieldErrors } from '../lib/validation';
import { FormField, inputBorder, inputClass } from './FormField';
import { useToast } from './Toast';
import { Button } from './ui';

interface Props {
  month: string;
  categories: Category[];
  budget?: BudgetWithProgress;
  onSaved: () => void;
  onCancel: () => void;
}

const FIELD_MAP: Record<string, BudgetField> = { categoryId: 'categoryId', month: 'month', limitCents: 'limit' };

export function BudgetForm({ month, categories, budget, onSaved, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<BudgetFormValues>({
    categoryId: budget ? String(budget.categoryId) : '',
    month,
    limit: budget ? centsToInput(budget.limitCents) : '',
  });
  const [errors, setErrors] = useState<FieldErrors<BudgetField>>({});
  const [saving, setSaving] = useState(false);
  const options = categories.filter((c) => c.type === 'expense');

  function set<K extends BudgetField>(key: K, value: BudgetFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateBudget(values);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    const limitCents = parseAmountToCents(values.limit) ?? 0;
    setSaving(true);
    try {
      if (budget) await api.budgets.update(budget.id, limitCents);
      else await api.budgets.create({ categoryId: Number(values.categoryId), month: values.month, limitCents });
      toast.success(budget ? 'Budget updated' : 'Budget added');
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped = mapServerErrors(err, FIELD_MAP);
        setErrors(err.code === 'CONFLICT' ? { ...mapped.errors, categoryId: err.message } : mapped.errors);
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
      <FormField
        label="Category"
        error={errors.categoryId}
        hint={options.length === 0 ? 'No expense categories yet. Create one on the Categories page.' : undefined}
      >
        {(p) => (
          <select
            {...p}
            value={values.categoryId}
            disabled={Boolean(budget)}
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
      <FormField label="Limit" error={errors.limit} hint="Monthly spending limit, e.g. 500.00">
        {(p) => (
          <input
            {...p}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={values.limit}
            onChange={(e) => set('limit', e.target.value)}
            className={`${inputClass} ${inputBorder(Boolean(errors.limit))}`}
          />
        )}
      </FormField>
      {errors.month && (
        <p data-testid="form-error" className="text-sm font-medium text-rose-700">
          {errors.month}
        </p>
      )}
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
