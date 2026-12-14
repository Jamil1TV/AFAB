"use client";

import {
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  Plus,
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { formatCurrency } from "@/lib/currency";
import { EmptyState } from "@/components/dashboard/EmptyState";

interface RecentTxItem {
  id: string | number;
  name?: string;
  description?: string;
  date?: string;
  initials?: string;
  isCredit?: boolean;
  rawAmount?: number;
  amount?: string;
  status?: string;
  category?: string;
  reference?: string;
}

export function RecentTransactions({
  transactions,
  currency = "USD",
}: {
  transactions: RecentTxItem[];
  currency?: string;
}) {
  const tTx = useTranslations("Dashboard.transactions");
  const locale = useLocale();
  const isAr = locale === "ar";

  return (
    <div className="afab-card flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h3 className="afab-card-title">{tTx("title")}</h3>
        <Link
          href="/dashboard/transactions"
          className="text-xs font-medium text-primary-text hover:underline"
        >
          {tTx("viewAll")}
        </Link>
      </div>

      {!transactions || transactions.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title={
            isAr ? "لا توجد معاملات مسجلة بعد" : "No transactions recorded yet"
          }
          description={
            isAr
              ? "أضف أول إيراد أو مصروف لعرض التدفق النقدي والمؤشرات الفعلية."
              : "Add your first income or expense to see real-time cash flow and metrics."
          }
          action={
            <Link href="/dashboard/transactions" className="afab-btn-primary">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isAr ? "إضافة معاملة" : "Add Transaction"}</span>
            </Link>
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="afab-table">
            <thead className="afab-thead">
              <tr>
                <th className="afab-th">{isAr ? "التاريخ" : "Date"}</th>
                <th className="afab-th">{isAr ? "البيان" : "Description"}</th>
                <th className="afab-th">{isAr ? "الحالة" : "Status"}</th>
                <th className="afab-th text-end">{isAr ? "المبلغ" : "Amount"}</th>
              </tr>
            </thead>
            <tbody className="afab-tbody">
              {transactions.map((tx) => {
                const completed =
                  tx.status === "Completed" || tx.status === "COMPLETED";
                const displayAmount =
                  tx.rawAmount != null
                    ? formatCurrency(tx.rawAmount, currency)
                    : tx.amount || "";
                return (
                  <tr key={tx.id} className="afab-tr">
                    <td className="afab-td whitespace-nowrap text-muted-foreground">
                      {tx.date}
                    </td>
                    <td className="afab-td">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-surface-subtle font-mono text-[10.5px] font-medium text-text-secondary">
                          {tx.initials || "TX"}
                        </span>
                        <div className="min-w-0">
                          <span className="block truncate font-medium text-foreground">
                            {tx.name || tx.description}
                          </span>
                          {tx.reference && (
                            <span className="font-mono text-[11px] text-muted-foreground">
                              <bdi dir="ltr">{tx.reference}</bdi>
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="afab-td">
                      <span
                        className={`afab-badge ${
                          completed ? "afab-badge-success" : "afab-badge-warning"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            completed ? "bg-positive" : "bg-warning"
                          }`}
                          aria-hidden="true"
                        />
                        <span>{tx.status}</span>
                      </span>
                    </td>
                    <td className="afab-td text-end whitespace-nowrap">
                      <span
                        className={`inline-flex items-center justify-end gap-1 font-semibold ${
                          tx.isCredit ? "text-positive" : "text-foreground"
                        }`}
                      >
                        {tx.isCredit ? (
                          <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <ArrowDownLeft
                            className="h-3 w-3 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                        <bdi dir="ltr">{displayAmount}</bdi>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
