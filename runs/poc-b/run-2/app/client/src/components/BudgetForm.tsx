import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../api/client';
import { centsToInput, monthLabel, parseAmount } from '../lib/format';
import { validateBudget, type BudgetField, type BudgetFormValues, type FormErrors } from '../lib/validation';
import type { Budget, BudgetWithProgress, Category } from '../types';
import { Field } from './Field';
import { Spinner } from './states';
import { useToast } from './Toast';

interface Props {
  month: string;
  /** Expense categories that can still receive a budget (create mode). */
  categories: Category[];
  /** False when no expense category exists at all (so none can be budgeted yet). */
  hasExpenseCategories?: boolean;
  initial?: BudgetWithProgress;
  onSaved: (budget: Budget) => void;
  onCancel: () => void;
}

export function BudgetForm({ month, categories, hasExpenseCategories = true, initial, onSaved, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<BudgetFormValues>({
    categoryId: initial ? String(initial.categoryId) : '',
    limit: initial ? centsToInput(initial.limitCents) : '',
  });
  const [errors, setErrors] = useState<FormErrors<BudgetField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const found = validateBudget(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    const parsed = parseAmount(values.limit);
    if (!parsed.ok) return;
    setSaving(true);
    try {
      const saved = initial
        ? await api.budgets.update(initial.id, parsed.cents)
        : await api.budgets.create({ categoryId: Number(values.categoryId), month, limitCents: parsed.cents });
      toast.success(initial ? 'Budget updated' : 'Budget added');
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError) {
        const fe = err.fieldErrors;
        const mapped: FormErrors<BudgetField> = {};
        if (fe.categoryId) mapped.categoryId = fe.categoryId;
        if (fe.limitCents) mapped.limit = fe.limitCents;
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

  const noneLeft = !initial && categories.length === 0;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-slate-600">
        Budget for <strong className="font-semibold text-slate-900">{monthLabel(month)}</strong>
      </p>
      {formError && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800">
          {formError}
        </p>
      )}
      <Field
        label="Category"
        error={errors.categoryId}
        hint={
          noneLeft ? (
            hasExpenseCategories ? (
              'Every expense category already has a budget this month.'
            ) : (
              <>
                Create an expense category first on the{' '}
                <Link to="/categories" className="font-semibold text-brand-700 underline" onClick={onCancel}>
                  Categories page
                </Link>
                .
              </>
            )
          ) : undefined
        }
      >
        <select
          className="input"
          value={values.categoryId}
          disabled={Boolean(initial)}
          onChange={(e) => setValues({ ...values, categoryId: e.target.value })}
        >
          {initial ? (
            <option value={initial.categoryId}>{initial.categoryName}</option>
          ) : (
            <>
              <option value="">Select a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </>
          )}
        </select>
      </Field>
      <Field label="Limit" error={errors.limit} hint="Monthly spending limit, e.g. 400.00">
        <input
          className="input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={values.limit}
          onChange={(e) => setValues({ ...values, limit: e.target.value })}
        />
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
