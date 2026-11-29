import { useState } from "react";
import type { FormEvent } from "react";
import { ApiError, api, errorMessage } from "../api/client";
import type { Category, TxType } from "../api/types";
import { useToast } from "../hooks/useToast";
import { HEX_COLOR, validateCategoryForm } from "../lib/validation";
import type { CategoryField, CategoryFormValues, FieldErrors } from "../lib/validation";
import { Button } from "./Button";
import { FieldError, SelectField, TextField, controlClass } from "./Fields";
import { Modal } from "./Modal";

const PRESETS = [
  "#4f46e5",
  "#0ea5e9",
  "#059669",
  "#65a30d",
  "#d97706",
  "#ea580c",
  "#e11d48",
  "#c026d3",
  "#7c3aed",
  "#475569",
];

interface Props {
  category?: Category | null;
  onClose: () => void;
  onSaved: () => void;
}

export function CategoryFormModal({ category, onClose, onSaved }: Props) {
  const toast = useToast();
  const editing = Boolean(category);
  const [values, setValues] = useState<CategoryFormValues>({
    name: category?.name ?? "",
    type: category?.type ?? "expense",
    color: category?.color ?? PRESETS[0],
  });
  const [errors, setErrors] = useState<FieldErrors<CategoryField>>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends CategoryField>(key: K, value: CategoryFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateCategoryForm(values);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    const name = values.name.trim();
    const color = values.color.trim().toLowerCase();
    setSaving(true);
    try {
      if (category) await api.updateCategory(category.id, { name, color });
      else await api.createCategory({ name, type: values.type, color });
      toast.success(editing ? "Category updated." : "Category added.");
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped: FieldErrors<CategoryField> = {};
        if (err.code === "CONFLICT") mapped.name = err.message;
        for (const d of err.details) {
          if (d.field === "name" || d.field === "type" || d.field === "color") mapped[d.field] ??= d.message;
        }
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped);
          return;
        }
      }
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const colorValid = HEX_COLOR.test(values.color.trim());

  return (
    <Modal title={editing ? "Edit category" : "New category"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField
          label="Name"
          autoComplete="off"
          maxLength={80}
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          error={errors.name}
        />
        <SelectField
          label="Type"
          value={values.type}
          disabled={editing}
          onChange={(e) => set("type", e.target.value as TxType)}
          error={errors.type}
          hint={editing ? "A category's type cannot be changed." : undefined}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </SelectField>
        <div>
          <label htmlFor="category-color" className="mb-1.5 block text-sm font-medium text-slate-800">
            Color
          </label>
          <div className="flex items-center gap-3">
            <input
              id="category-color"
              type="color"
              value={colorValid ? values.color.trim().toLowerCase() : "#000000"}
              onChange={(e) => set("color", e.target.value)}
              className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
            />
            <input
              type="text"
              aria-label="Hex value"
              value={values.color}
              onChange={(e) => set("color", e.target.value)}
              maxLength={7}
              spellCheck={false}
              aria-invalid={errors.color ? true : undefined}
              className={`${controlClass} w-32 font-mono`}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Suggested swatches">
            {PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Use ${hex}`}
                aria-pressed={values.color.toLowerCase() === hex}
                onClick={() => set("color", hex)}
                className={`h-7 w-7 rounded-full ring-offset-2 ${
                  values.color.toLowerCase() === hex ? "ring-2 ring-slate-900" : "ring-1 ring-black/10"
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <FieldError message={errors.color} />
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
