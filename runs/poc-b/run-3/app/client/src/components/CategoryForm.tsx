import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage } from '../api/client';
import type { Category, CategoryInput } from '../api/types';
import { serverFieldErrors, validateCategory } from '../lib/validation';
import type { CategoryField, CategoryFormValues, FieldErrors } from '../lib/validation';
import { Button } from './Button';
import { FormError, SelectField, TextField } from './fields';
import { useToast } from './Toast';

export const COLOR_PRESETS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#64748b'];

interface Props {
  initial?: Category;
  onSubmit: (input: CategoryInput) => Promise<void>;
  onCancel: () => void;
}

const FIELD_MAP: Record<string, CategoryField> = { name: 'name', type: 'type', color: 'color' };

export function CategoryForm({ initial, onSubmit, onCancel }: Props) {
  const toast = useToast();
  const colorId = useId();
  const [values, setValues] = useState<CategoryFormValues>({
    name: initial?.name ?? '',
    type: initial?.type ?? 'expense',
    color: initial?.color ?? '#6366f1',
  });
  const [errors, setErrors] = useState<FieldErrors<CategoryField>>({});
  const [submitting, setSubmitting] = useState(false);
  const editing = Boolean(initial);

  const set = <K extends CategoryField>(key: K, value: CategoryFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const result = validateCategory(values);
    if (!result.value) {
      setErrors(result.errors);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(result.value);
    } catch (err) {
      setErrors(serverFieldErrors(err, FIELD_MAP, 'name'));
      toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <TextField
        label="Name"
        autoComplete="off"
        maxLength={80}
        value={values.name}
        error={errors.name}
        onChange={(e) => set('name', e.target.value)}
      />
      <SelectField
        label="Type"
        value={values.type}
        disabled={editing}
        error={errors.type}
        hint={editing ? 'A category type cannot be changed after creation.' : undefined}
        onChange={(e) => set('type', e.target.value as CategoryFormValues['type'])}
      >
        <option value="expense">Expense</option>
        <option value="income">Income</option>
      </SelectField>
      <div>
        <label htmlFor={colorId} className="mb-1.5 block text-sm font-medium text-slate-800">
          Color
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <input
            id={colorId}
            type="color"
            value={values.color}
            onChange={(e) => set('color', e.target.value)}
            aria-invalid={errors.color ? true : undefined}
            className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
          />
          <span className="font-mono text-sm text-slate-700">{values.color}</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Suggested swatches">
            {COLOR_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Swatch ${c}`}
                aria-pressed={values.color.toLowerCase() === c}
                onClick={() => set('color', c)}
                style={{ backgroundColor: c }}
                className={`h-6 w-6 rounded-full border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-1 ${
                  values.color.toLowerCase() === c ? 'border-slate-900' : 'border-white shadow-sm ring-1 ring-slate-200'
                }`}
              />
            ))}
          </div>
        </div>
        <FormError message={errors.color} />
      </div>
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
