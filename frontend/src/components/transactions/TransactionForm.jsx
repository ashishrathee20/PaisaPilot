import React, { useCallback, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { Button, Dialog, Field, Input, Segmented, Select } from "../ui";
import { useFinance } from "../../context/finance-context";
import { FormContext } from "./form-context";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "../../lib/categories";
import { dateInputToISO, errorMessage, localISODate } from "../../lib/format";

/**
 * One add/edit transaction dialog for the whole app. Any component can open it:
 *   const { openForm } = useTransactionForm();
 *   openForm({ type: "expense" })          // new expense
 *   openForm({ transaction })              // edit an existing one
 */

const emptyDraft = (type, accounts) => ({
  type,
  description: "",
  amount: "",
  category: type === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
  date: localISODate(),
  accountId: accounts.find((a) => a.isDefault)?._id ?? "",
});

const draftFrom = (t, accounts) => ({
  type: t.type,
  description: t.description,
  amount: String(t.amount),
  category: t.category,
  date: localISODate(new Date(t.date)),
  accountId: t.accountId ?? accounts.find((a) => a.isDefault)?._id ?? "",
});

function validate(d) {
  const errors = {};
  if (!d.description.trim()) errors.description = "Add a short description.";
  const amount = Number(d.amount);
  if (!d.amount || Number.isNaN(amount)) errors.amount = "Enter an amount.";
  else if (amount <= 0) errors.amount = "Amount must be more than ₹0.";
  else if (amount > 1e10) errors.amount = "That amount is too large.";
  else if (!/^\d+(\.\d{1,2})?$/.test(d.amount.trim())) errors.amount = "Use at most 2 decimal places.";
  if (!d.date) errors.date = "Pick a date.";
  return errors;
}

export function TransactionFormProvider({ children }) {
  const { accounts, addTransaction, updateTransaction } = useFinance();
  const [state, setState] = useState({ open: false, editing: null, draft: null, lockType: false });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const openForm = useCallback(
    ({ type = "expense", transaction = null, lockType = false } = {}) => {
      setErrors({});
      setState({
        open: true,
        editing: transaction,
        lockType: lockType || !!transaction,
        draft: transaction ? draftFrom(transaction, accounts) : emptyDraft(type, accounts),
      });
    },
    [accounts],
  );
  const close = () => !saving && setState((s) => ({ ...s, open: false }));
  const set = (field) => (e) => setState((s) => ({ ...s, draft: { ...s.draft, [field]: e.target.value } }));

  const setType = (type) =>
    setState((s) => ({
      ...s,
      draft: { ...s.draft, type, category: (type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES)[0] },
    }));

  const submit = async (e) => {
    e.preventDefault();
    const d = state.draft;
    const found = validate(d);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const body = { ...d, description: d.description.trim(), amount: Number(d.amount), date: dateInputToISO(d.date) };
      if (state.editing) await updateTransaction(state.editing.id, body);
      else await addTransaction(body);
      toast.success(state.editing ? "Transaction updated" : `${d.type === "income" ? "Income" : "Expense"} added`);
      setState((s) => ({ ...s, open: false }));
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save the transaction."));
    } finally {
      setSaving(false);
    }
  };

  const value = useMemo(() => ({ openForm }), [openForm]);
  const d = state.draft;
  const categories = d ? (d.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES) : [];
  // Keep a category that isn't in the standard list (e.g. from a CSV import) selectable when editing
  const categoryOptions = d && !categories.includes(d.category) ? [d.category, ...categories] : categories;

  return (
    <FormContext.Provider value={value}>
      {children}
      <Dialog
        open={state.open}
        onClose={close}
        title={state.editing ? "Edit transaction" : "New transaction"}
        description={state.editing ? undefined : "Record money coming in or going out."}
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="txn-form" loading={saving}>
              {state.editing ? "Save changes" : "Add transaction"}
            </Button>
          </>
        }
      >
        {d && (
          <form id="txn-form" onSubmit={submit} noValidate className="space-y-4">
            {!state.lockType && (
              <Segmented
                label="Transaction type"
                value={d.type}
                onChange={setType}
                className="w-full [&>button]:flex-1"
                options={[
                  { value: "expense", label: "Expense" },
                  { value: "income", label: "Income" },
                ]}
              />
            )}
            <Field label="Description" error={errors.description}>
              <Input value={d.description} onChange={set("description")} maxLength={200} placeholder={d.type === "income" ? "e.g. November salary" : "e.g. Groceries at DMart"} data-autofocus />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Amount (₹)" error={errors.amount}>
                <Input value={d.amount} onChange={set("amount")} inputMode="decimal" placeholder="0.00" className="tabular" />
              </Field>
              <Field label="Date" error={errors.date}>
                <Input type="date" value={d.date} onChange={set("date")} max={localISODate()} />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Category">
                <Select value={d.category} onChange={set("category")}>
                  {categoryOptions.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              {accounts.length > 0 && (
                <Field label="Account">
                  <Select value={d.accountId} onChange={set("accountId")}>
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name}
                        {a.isDefault ? " (default)" : ""}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
          </form>
        )}
      </Dialog>
    </FormContext.Provider>
  );
}
