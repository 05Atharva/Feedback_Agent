import { useState, type FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import { validateCategory, type CategoryField, type CategoryFormValues, type FormErrors } from '../lib/validation';
import type { Category, TxType } from '../types';
import { Field } from './Field';
import { Spinner } from './states';
import { useToast } from './Toast';

interface Props {
  initial?: Category;
  defaultType?: TxType;
  onSaved: (category: Category) => void;
  onCancel: () => void;
}

export const PRESET_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#64748b'];

export function CategoryForm({ initial, defaultType = 'expense', onSaved, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<CategoryFormValues>({
    name: initial?.name ?? '',
    type: initial?.type ?? defaultType,
    color: initial?.color ?? '#6366f1',
  });
  const [errors, setErrors] = useState<FormErrors<CategoryField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const found = validateCategory(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    const name = values.name.trim();
    const color = values.color.toLowerCase();
    setSaving(true);
    try {
      const saved = initial
        ? await api.categories.update(initial.id, { name, color })
        : await api.categories.create({ name, type: values.type, color });
      toast.success(initial ? 'Category updated' : 'Category added');
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError) {
        const fe = err.fieldErrors;
        const mapped: FormErrors<CategoryField> = {};
        for (const key of ['name', 'type', 'color'] as const) if (fe[key]) mapped[key] = fe[key];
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
      <Field label="Name" error={errors.name}>
        <input className="input" type="text" maxLength={80} value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} />
      </Field>
      <Field label="Type" error={errors.type} hint={initial ? 'The type cannot be changed after a category is created.' : undefined}>
        <select
          className="input"
          value={values.type}
          disabled={Boolean(initial)}
          onChange={(e) => setValues({ ...values, type: e.target.value as TxType })}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </Field>
      <div>
        <Field label="Color" error={errors.color}>
          <input
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
            type="color"
            value={/^#[0-9a-fA-F]{6}$/.test(values.color) ? values.color.toLowerCase() : '#000000'}
            onChange={(e) => setValues({ ...values, color: e.target.value })}
          />
        </Field>
        <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Swatches">
          {PRESET_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Preset ${c}`}
              aria-pressed={values.color.toLowerCase() === c}
              onClick={() => setValues({ ...values, color: c })}
              className={`h-7 w-7 rounded-full border-2 ${values.color.toLowerCase() === c ? 'border-slate-900' : 'border-white ring-1 ring-slate-300'}`}
              style={{ backgroundColor: c }}
            />
          ))}
          <span className="ml-1 font-mono text-xs text-slate-600">{values.color.toLowerCase()}</span>
        </div>
      </div>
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
