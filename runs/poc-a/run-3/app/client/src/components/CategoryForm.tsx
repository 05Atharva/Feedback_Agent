import { useState, type FormEvent } from 'react';
import { api, ApiError, type Category, type TransactionType } from '../api';
import { errorMessage } from '../hooks/useQuery';
import { mapServerErrors, validateCategory, type CategoryField, type CategoryFormValues, type FieldErrors } from '../lib/validation';
import { FormField, inputBorder, inputClass } from './FormField';
import { useToast } from './Toast';
import { Button } from './ui';

interface Props {
  category?: Category;
  defaultType?: TransactionType;
  onSaved: () => void;
  onCancel: () => void;
}

const FIELD_MAP: Record<string, CategoryField> = { name: 'name', type: 'type', color: 'color' };

export function CategoryForm({ category, defaultType = 'expense', onSaved, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<CategoryFormValues>({
    name: category?.name ?? '',
    type: category?.type ?? defaultType,
    color: category?.color ?? '#6366f1',
  });
  const [errors, setErrors] = useState<FieldErrors<CategoryField>>({});
  const [saving, setSaving] = useState(false);

  function set<K extends CategoryField>(key: K, value: CategoryFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateCategory(values);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setSaving(true);
    try {
      const name = values.name.trim();
      if (category) await api.categories.update(category.id, { name, color: values.color });
      else await api.categories.create({ name, type: values.type, color: values.color });
      toast.success(category ? 'Category updated' : 'Category added');
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped = mapServerErrors(err, FIELD_MAP);
        setErrors(err.code === 'CONFLICT' ? { ...mapped.errors, name: err.message } : mapped.errors);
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
      <FormField label="Name" error={errors.name}>
        {(p) => (
          <input
            {...p}
            type="text"
            autoComplete="off"
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
            className={`${inputClass} ${inputBorder(Boolean(errors.name))}`}
          />
        )}
      </FormField>
      <FormField label="Type" error={errors.type} hint={category ? 'The type cannot be changed after a category is created.' : undefined}>
        {(p) => (
          <select
            {...p}
            value={values.type}
            disabled={Boolean(category)}
            onChange={(e) => set('type', e.target.value as TransactionType)}
            className={`${inputClass} ${inputBorder(Boolean(errors.type))}`}
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        )}
      </FormField>
      <FormField label="Color" error={errors.color}>
        {(p) => (
          <div className="flex items-center gap-3">
            <input
              {...p}
              type="color"
              value={values.color}
              onChange={(e) => set('color', e.target.value)}
              className="h-10 w-16 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
            />
            <span className="font-mono text-sm text-slate-700">{values.color}</span>
          </div>
        )}
      </FormField>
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
