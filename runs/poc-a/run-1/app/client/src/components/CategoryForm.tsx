import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import { mapServerDetails, validateCategory } from '../lib/validators';
import type { CategoryValues, Errors } from '../lib/validators';
import type { Category } from '../types';
import { useToast } from './Toast';
import { Button, Field, FormBanner, inputClass } from './ui';

const FIELD_MAP: Record<string, keyof CategoryValues> = { name: 'name', type: 'type', color: 'color' };

export function CategoryForm({
  initial,
  defaultType = 'expense',
  onSaved,
  onCancel,
}: {
  initial?: Category;
  defaultType?: Category['type'];
  onSaved: (c: Category) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [values, setValues] = useState<CategoryValues>({
    name: initial?.name ?? '',
    type: initial?.type ?? defaultType,
    color: initial?.color ?? '#6366f1',
  });
  const [errors, setErrors] = useState<Errors<keyof CategoryValues>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof CategoryValues>(key: K, value: CategoryValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    const found = validateCategory(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const name = values.name.trim();
      const saved = initial
        ? await api.updateCategory(initial.id, { name, color: values.color })
        : await api.createCategory({ name, type: values.type, color: values.color });
      toast.success(initial ? 'Category updated' : 'Category added');
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        const { errors: mapped, rest } = mapServerDetails(err.details, FIELD_MAP);
        setErrors(mapped);
        setBanner(rest[0]?.message ?? 'Please fix the highlighted fields.');
      } else if (err instanceof ApiError && err.code === 'CONFLICT') {
        setErrors({ name: err.message });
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
      <Field label="Name" error={errors.name}>
        {(p) => (
          <input
            {...p}
            type="text"
            autoComplete="off"
            className={inputClass}
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Type"
        error={errors.type}
        hint={initial ? "A category's type can't be changed after it's created." : undefined}
      >
        {(p) => (
          <select
            {...p}
            className={inputClass}
            disabled={Boolean(initial)}
            value={values.type}
            onChange={(e) => set('type', e.target.value as Category['type'])}
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        )}
      </Field>
      <Field label="Color" error={errors.color}>
        {(p) => (
          <div className="flex items-center gap-3">
            <input
              {...p}
              type="color"
              className="h-10 w-16 cursor-pointer rounded-lg border border-slate-400 bg-white p-1"
              value={values.color}
              onChange={(e) => set('color', e.target.value)}
            />
            <span className="font-mono text-sm uppercase text-slate-700" aria-hidden="true">
              {values.color}
            </span>
          </div>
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
