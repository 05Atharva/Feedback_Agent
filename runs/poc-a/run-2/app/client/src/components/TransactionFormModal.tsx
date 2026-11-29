import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, api, errorMessage } from "../api/client";
import type { Category, Transaction, TxType } from "../api/types";
import { useToast } from "../hooks/useToast";
import { todayISO } from "../lib/dates";
import { centsToDecimal, decimalToCents } from "../lib/money";
import { validateTransactionForm } from "../lib/validation";
import type { FieldErrors, TransactionField, TransactionFormValues } from "../lib/validation";
import { Button } from "./Button";
import { SelectField, TextAreaField, TextField } from "./Fields";
import { Modal } from "./Modal";

interface Props {
  categories: Category[];
  transaction?: Transaction | null;
  onClose: () => void;
  onSaved: () => void;
}

const SERVER_FIELD: Record<string, TransactionField> = {
  type: "type",
  amountCents: "amount",
  categoryId: "categoryId",
  date: "date",
  description: "description",
  notes: "notes",
};

export function TransactionFormModal({ categories, transaction, onClose, onSaved }: Props) {
  const toast = useToast();
  const editing = Boolean(transaction);
  const [values, setValues] = useState<TransactionFormValues>(() =>
    transaction
      ? {
          type: transaction.type,
          amount: centsToDecimal(transaction.amountCents),
          categoryId: String(transaction.categoryId),
          date: transaction.date,
          description: transaction.description,
          notes: transaction.notes ?? "",
        }
      : { type: "expense", amount: "", categoryId: "", date: todayISO(), description: "", notes: "" },
  );
  const [errors, setErrors] = useState<FieldErrors<TransactionField>>({});
  const [saving, setSaving] = useState(false);

  const options = useMemo(() => categories.filter((c) => c.type === values.type), [categories, values.type]);

  const set = <K extends TransactionField>(key: K, value: TransactionFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const changeType = (type: TxType) => {
    setValues((v) => {
      const stillValid = categories.some((c) => String(c.id) === v.categoryId && c.type === type);
      return { ...v, type, categoryId: stillValid ? v.categoryId : "" };
    });
    setErrors((e) => ({ ...e, type: undefined, categoryId: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateTransactionForm(values, categories);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    const payload = {
      type: values.type,
      amountCents: decimalToCents(values.amount) as number,
      categoryId: Number(values.categoryId),
      date: values.date,
      description: values.description.trim(),
      notes: values.notes.trim() === "" ? null : values.notes.trim(),
    };
    setSaving(true);
    try {
      if (transaction) await api.updateTransaction(transaction.id, payload);
      else await api.createTransaction(payload);
      toast.success(editing ? "Transaction updated." : "Transaction added.");
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && err.details.length > 0) {
        const mapped: FieldErrors<TransactionField> = {};
        for (const d of err.details) {
          const key = SERVER_FIELD[d.field];
          if (key && !mapped[key]) mapped[key] = d.message.charAt(0).toUpperCase() + d.message.slice(1);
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
    <Modal title={editing ? "Edit transaction" : "New transaction"} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Type" value={values.type} onChange={(e) => changeType(e.target.value as TxType)} error={errors.type}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </SelectField>
          <TextField
            label="Amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={values.amount}
            onChange={(e) => set("amount", e.target.value)}
            error={errors.amount}
          />
        </div>
        <SelectField
          label="Category"
          value={values.categoryId}
          onChange={(e) => set("categoryId", e.target.value)}
          error={errors.categoryId}
          hint={options.length === 0 ? `No ${values.type} categories yet. Create one first.` : undefined}
        >
          <option value="">Select a category</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <TextField label="Date" type="date" value={values.date} onChange={(e) => set("date", e.target.value)} error={errors.date} />
        <TextField
          label="Description"
          autoComplete="off"
          maxLength={200}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          error={errors.description}
        />
        <TextAreaField
          label="Notes"
          rows={3}
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          error={errors.notes}
          hint="Optional"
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
