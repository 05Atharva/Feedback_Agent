import { useState } from "react";
import type { FormEvent } from "react";
import { ApiError, api, errorMessage } from "../api/client";
import type { BudgetWithProgress, Category } from "../api/types";
import { useToast } from "../hooks/useToast";
import { monthLabel } from "../lib/dates";
import { centsToDecimal, decimalToCents } from "../lib/money";
import { validateBudgetForm } from "../lib/validation";
import type { BudgetField, BudgetFormValues, FieldErrors } from "../lib/validation";
import { Button } from "./Button";
import { SelectField, TextField } from "./Fields";
import { Modal } from "./Modal";

interface Props {
  month: string;
  categories: Category[];
  budget?: BudgetWithProgress | null;
  onClose: () => void;
  onSaved: () => void;
}

export function BudgetFormModal({ month, categories, budget, onClose, onSaved }: Props) {
  const toast = useToast();
  const editing = Boolean(budget);
  const [values, setValues] = useState<BudgetFormValues>({
    categoryId: budget ? String(budget.categoryId) : "",
    limit: budget ? centsToDecimal(budget.limitCents) : "",
  });
  const [errors, setErrors] = useState<FieldErrors<BudgetField>>({});
  const [saving, setSaving] = useState(false);
  const expense = categories.filter((c) => c.type === "expense");

  const set = <K extends BudgetField>(key: K, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateBudgetForm(values);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    const limitCents = decimalToCents(values.limit) as number;
    setSaving(true);
    try {
      if (budget) await api.updateBudget(budget.id, limitCents);
      else await api.createBudget({ categoryId: Number(values.categoryId), month, limitCents });
      toast.success(editing ? "Budget updated." : "Budget added.");
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped: FieldErrors<BudgetField> = {};
        if (err.code === "CONFLICT") mapped.categoryId = err.message;
        for (const d of err.details) {
          if (d.field === "categoryId") mapped.categoryId ??= d.message;
          if (d.field === "limitCents") mapped.limit ??= d.message;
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

  return (
    <Modal title={editing ? "Edit budget" : "New budget"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
          Monthly budget for <span className="font-semibold">{monthLabel(month)}</span>
        </p>
        <SelectField
          label="Category"
          value={values.categoryId}
          disabled={editing}
          onChange={(e) => set("categoryId", e.target.value)}
          error={errors.categoryId}
          hint={expense.length === 0 ? "No expense categories yet. Create one first." : undefined}
        >
          <option value="">Select a category</option>
          {expense.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Limit"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={values.limit}
          onChange={(e) => set("limit", e.target.value)}
          error={errors.limit}
        />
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
