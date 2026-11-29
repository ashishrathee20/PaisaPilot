import React from "react";
import { Plus } from "lucide-react";
import { Button, PageHeader } from "../components/ui";
import TransactionsTable from "../components/transactions/TransactionsTable";
import { useTransactionFilters } from "../components/transactions/useTransactionFilters";
import { useTransactionForm } from "../components/transactions/form-context";

export default function Transactions() {
  const f = useTransactionFilters();
  const { openForm } = useTransactionForm();
  return (
    <>
      <PageHeader
        title="Transactions"
        description="Search, filter and manage every income and expense in one place."
        actions={
          <Button icon={Plus} onClick={() => openForm({ type: "expense" })}>
            Add transaction
          </Button>
        }
      />
      <TransactionsTable f={f} />
    </>
  );
}
