import { createContext, useContext } from "react";

/** See FinanceProvider (FinanceContext.jsx) for what this holds. */
export const FinanceContext = createContext(null);

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance must be used inside <FinanceProvider>");
  return ctx;
}
