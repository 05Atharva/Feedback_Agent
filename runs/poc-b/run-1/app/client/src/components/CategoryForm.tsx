import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Category, CategoryType } from '../api/types';
import { errorMessage, mapServerErrors } from '../lib/serverErrors';
import { validateCategory, type CategoryField, type CategoryValues, type Errors } from '../lib/validation';
import { Button } from './Button';
import { Field, inputClass } from './Field';
import { useToast } from './Toast';

interface Props {
  category?: Category;
  defaultType?: CategoryType;
  onSaved: () => void;
  onCancel: () => void;
}

const SERVER_FIELDS: Record<string, CategoryField> = { name: 'name', type: 'type', color: 'color' };

interface ColorInputProps {
  value: string;
  onChange: (color: string) => void;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/** Color picker with its hex value; Field's id/aria props land on the real input. */
function ColorInput({ value, onChange, ...aria }: ColorInputProps) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="color"
        className="h-10 w-16 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...aria}
      />
      <span className="font-mono text-sm text-slate-700">{value.toLowerCase()}</span>
    </div>
  );
}

export function CategoryForm({ category, defaultType = 'expense', onSaved, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<CategoryValues>({
    name: category?.name ?? '',
    type: category?.type ?? defaultType,
    color: category?.color ?? '#4f46e5',
  });
  const [errors, setErrors] = useState<Errors<CategoryField>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateCategory(values);
    setErrors(found);
    if (Object.keys(found).length > 0 || values.type === '') return;
    setSaving(true);
    try {
      const name = values.name.trim();
      const color = values.color.toLowerCase();
      if (category) await api.updateCategory(category.id, { name, color });
      else await api.createCategory({ name, type: values.type, color });
      toast.success(category ? 'Category updated' : 'Category added');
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
      <Field label="Name" error={errors.name}>
        <input
          type="text"
          className={inputClass}
          value={values.name}
          onChange={(e) => setValues({ ...values, name: e.target.value })}
        />
      </Field>
      <Field label="Type" error={errors.type} hint={category ? 'A category type cannot be changed after creation.' : undefined}>
        <select
          className={inputClass}
          value={values.type}
          disabled={!!category}
          onChange={(e) => setValues({ ...values, type: e.target.value as CategoryType })}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </Field>
      <Field label="Color" error={errors.color}>
        <ColorInput value={values.color} onChange={(color) => setValues({ ...values, color })} />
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
