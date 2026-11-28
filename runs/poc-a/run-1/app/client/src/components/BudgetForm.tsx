import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import { monthLabel } from '../lib/date';
import { centsToDecimal } from '../lib/money';
import { mapServerDetails, validateBudget } from '../lib/validators';
import type { BudgetValues, Errors } from '../lib/validators';
import type { Budget, BudgetWithProgress, Category } from '../types';
import { useToast } from './Toast';
import { Button, Field, FormBanner, inputClass } from './ui';

const FIELD_MAP: Record<string, keyof BudgetValues> = { categoryId: 'categoryId', limitCents: 'limit' };

export function BudgetForm({
  month,
  categories,
  existing,
  initial,
  onSaved,
  onCancel,
}: {
  month: string;
  /** All categories; only expense categories without a budget this month are offered. */
  categories: Category[];
  existing: BudgetWithProgress[];
  initial?: BudgetWithProgress;
  onSaved: (b: Budget) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [values, setValues] = useState<BudgetValues>({
    categoryId: initial ? String(initial.categoryId) : '',
    limit: initial ? centsToDecimal(initial.limitCents) : '',
  });
  const [errors, setErrors] = useState<Errors<keyof BudgetValues>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const taken = new Set(existing.map((b) => b.categoryId));
  const options = categories.filter((c) => c.type === 'expense' && !taken.has(c.id));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    const { errors: found, cents } = validateBudget(values);
    setErrors(found);
    if (Object.keys(found).length > 0 || cents === null) return;

    setSaving(true);
    try {
      const saved = initial
        ? await api.updateBudget(initial.id, { limitCents: cents })
        : await api.createBudget({ categoryId: Number(values.categoryId), month, limitCents: cents });
      toast.success(initial ? 'Budget updated' : 'Budget added');
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        const { errors: mapped, rest } = mapServerDetails(err.details, FIELD_MAP);
        setErrors(mapped);
        setBanner(rest[0]?.message ?? 'Please fix the highlighted fields.');
      } else if (err instanceof ApiError && err.code === 'CONFLICT') {
        setErrors({ categoryId: err.message });
        toast.error(err.message);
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
      <p className="text-sm text-slate-600">Budget for {monthLabel(month)}</p>
      <Field
        label="Category"
        error={errors.categoryId}
        hint={!initial && options.length === 0 ? 'Every expense category already has a budget this month.' : undefined}
      >
        {(p) => (
          <select
            {...p}
            className={inputClass}
            disabled={Boolean(initial)}
            value={values.categoryId}
            onChange={(e) => {
              setValues((v) => ({ ...v, categoryId: e.target.value }));
              setErrors((x) => ({ ...x, categoryId: undefined }));
            }}
          >
            {initial ? (
              <option value={initial.categoryId}>{initial.categoryName}</option>
            ) : (
              <>
                <option value="">Select a category</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </>
            )}
          </select>
        )}
      </Field>
      <Field label="Limit" error={errors.limit} hint="Monthly limit, for example 250.00">
        {(p) => (
          <input
            {...p}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={inputClass}
            value={values.limit}
            onChange={(e) => {
              setValues((v) => ({ ...v, limit: e.target.value }));
              setErrors((x) => ({ ...x, limit: undefined }));
            }}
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
