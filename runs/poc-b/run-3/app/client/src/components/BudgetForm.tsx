import { useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage } from '../api/client';
import type { BudgetWithProgress, Category } from '../api/types';
import { centsToInput } from '../lib/money';
import { serverFieldErrors, validateBudget } from '../lib/validation';
import type { BudgetField, BudgetFormValues, FieldErrors } from '../lib/validation';
import { Button } from './Button';
import { SelectField, TextField } from './fields';
import { useToast } from './Toast';

interface Props {
  /** Expense categories that can still receive a budget this month. */
  categories: Category[];
  /** When editing, only the limit can change. */
  initial?: BudgetWithProgress;
  onSubmit: (input: { categoryId: number; limitCents: number }) => Promise<void>;
  onCancel: () => void;
}

const FIELD_MAP: Record<string, BudgetField> = { categoryId: 'categoryId', limitCents: 'limit' };

export function BudgetForm({ categories, initial, onSubmit, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<BudgetFormValues>({
    categoryId: initial ? String(initial.categoryId) : '',
    limit: initial ? centsToInput(initial.limitCents) : '',
  });
  const [errors, setErrors] = useState<FieldErrors<BudgetField>>({});
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends BudgetField>(key: K, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const result = validateBudget(values);
    if (result.categoryId === undefined || result.limitCents === undefined) {
      setErrors(result.errors);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ categoryId: result.categoryId, limitCents: result.limitCents });
    } catch (err) {
      setErrors(serverFieldErrors(err, FIELD_MAP, 'categoryId'));
      toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <SelectField
        label="Category"
        value={values.categoryId}
        disabled={Boolean(initial)}
        error={errors.categoryId}
        hint={!initial && categories.length === 0 ? 'Every expense category already has a budget for this month.' : undefined}
        onChange={(e) => set('categoryId', e.target.value)}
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
      </SelectField>
      <TextField
        label="Limit"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        value={values.limit}
        error={errors.limit}
        onChange={(e) => set('limit', e.target.value)}
      />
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
