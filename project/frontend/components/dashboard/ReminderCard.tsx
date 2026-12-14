"use client";

import { Clock, Calendar, FileText, Repeat } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type { ReminderItem } from "@/lib/api/dashboard";

export function ReminderCard({ reminders }: { reminders: ReminderItem[] }) {
  const tReminders = useTranslations("Dashboard.reminders");
  const locale = useLocale();
  const isAr = locale === "ar";

  const getIcon = (type?: string) => {
    switch (type) {
      case "Tax":
        return <FileText className="h-4 w-4" aria-hidden="true" />;
      case "Meeting":
        return <Calendar className="h-4 w-4" aria-hidden="true" />;
      case "Subscription":
        return <Repeat className="h-4 w-4" aria-hidden="true" />;
      default:
        return <Clock className="h-4 w-4" aria-hidden="true" />;
    }
  };

  const getColor = (type?: string) => {
    switch (type) {
      case "Tax":
        return "border-warning/25 bg-warning-soft text-warning";
      case "Meeting":
        return "border-accent-2/25 bg-accent-2-soft text-accent-2";
      case "Subscription":
        return "border-primary/25 bg-primary-soft text-primary-text";
      default:
        return "border-border bg-surface-subtle text-muted-foreground";
    }
  };

  return (
    <div className="afab-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h3 className="afab-card-title">{tReminders("title")}</h3>
        <Link
          href="/dashboard/calendar"
          className="text-xs font-medium text-primary-text hover:underline"
        >
          {tReminders("viewAll")}
        </Link>
      </div>

      {!reminders || reminders.length === 0 ? (
        <EmptyState
          icon={Clock}
          className="py-10"
          title={isAr ? "لا توجد تذكيرات قادمة" : "No upcoming reminders"}
          description={
            isAr
              ? "ستظهر هنا مواعيد الضرائب والفواتير المجدولة."
              : "Scheduled tax deadlines and billing reminders will appear here."
          }
        />
      ) : (
        <div className="divide-y divide-border">
          {reminders.map((reminder) => (
            <div
              key={reminder.id}
              className="flex items-start gap-3 px-5 py-3.5"
            >
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${getColor(
                  reminder.type
                )}`}
              >
                {getIcon(reminder.type)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {reminder.title}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{reminder.date}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
