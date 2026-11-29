import { createContext, useContext } from "react";

export const FormContext = createContext(null);

/** Opens the shared add/edit transaction dialog (see TransactionFormProvider). */
export function useTransactionForm() {
  const ctx = useContext(FormContext);
  if (!ctx) throw new Error("useTransactionForm must be used inside <TransactionFormProvider>");
  return ctx;
}
