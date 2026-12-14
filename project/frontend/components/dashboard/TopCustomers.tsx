"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Users } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { formatCurrency } from "@/lib/currency";
import { CustomerItem } from "@/lib/api/dashboard";
import { CustomerService } from "@/lib/api/customers";
import { EmptyState } from "@/components/dashboard/EmptyState";

type TopCustomerDisplay = CustomerItem & {
  email?: string;
  ordersCount?: number;
};

function isAvatarImageUrl(value?: string): boolean {
  if (!value) return false;
  return /^(https?:\/\/|\/|data:image\/)/i.test(value.trim());
}

export function TopCustomers({
  customers,
  currency = "USD",
}: {
  customers: TopCustomerDisplay[];
  currency?: string;
}) {
  const tCust = useTranslations("Dashboard.customers");
  const locale = useLocale();
  const isAr = locale === "ar";
  const [storedCustomers, setStoredCustomers] = useState<TopCustomerDisplay[]>(
    []
  );

  useEffect(() => {
    if (!customers || customers.length === 0) {
      CustomerService.getSummary("month", currency)
        .then((res) => {
          if (res?.topCustomers?.length) {
            setStoredCustomers(res.topCustomers);
          }
        })
        .catch(() => {});
    }
  }, [customers, currency]);

  const list = customers && customers.length > 0 ? customers : storedCustomers;

  return (
    <div className="afab-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h3 className="afab-card-title">{tCust("title")}</h3>
        <Link
          href="/dashboard/customers"
          className="text-xs font-medium text-primary-text hover:underline"
        >
          {tCust("viewAll")}
        </Link>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={Users}
          className="py-10"
          title={isAr ? "لا يوجد عملاء بعد" : "No customers yet"}
          description={
            isAr
              ? "أضف العملاء وسجل الطلبات لمتابعة أعلى الحسابات إيراداً."
              : "Add customers and record orders to track your highest-revenue accounts."
          }
        />
      ) : (
        <div className="divide-y divide-border">
          {list.map((customer) => (
            <div
              key={customer.id}
              className="group flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-surface-subtle/60"
            >
              <Link
                href="/dashboard/customers"
                className="flex min-w-0 items-center gap-3"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-subtle text-xs font-semibold text-foreground">
                  {customer.avatar && isAvatarImageUrl(customer.avatar) ? (
                    <img
                      src={customer.avatar}
                      alt={customer.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>
                      {customer.avatar && customer.avatar.trim().length <= 3
                        ? customer.avatar.trim().toUpperCase()
                        : (customer.name || "C").charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-primary-text">
                    {customer.name}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {customer.ordersCount != null
                      ? isAr
                        ? `${customer.ordersCount} طلبات`
                        : `${customer.ordersCount} orders`
                      : customer.email ||
                        (isAr ? "عميل نشط" : "Active customer")}
                  </p>
                </div>
              </Link>

              <div className="flex shrink-0 items-center gap-2 text-end sm:gap-3">
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    <bdi dir="ltr">
                      {formatCurrency(customer.revenue || 0, currency)}
                    </bdi>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {tCust("revenue")}
                  </div>
                </div>
                <Link
                  href="/dashboard/customers"
                  aria-label={customer.name}
                  className="afab-icon-btn"
                >
                  <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
