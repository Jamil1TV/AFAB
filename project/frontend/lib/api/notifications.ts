import { fetchClient, fetchCachedClient, invalidateApiCache } from "./client";

export interface NotificationItem {
  id: string;
  type: string;
  severity: "INFO" | "SUCCESS" | "WARNING" | "ERROR" | "HIGH" | "MEDIUM";
  title: string;
  message: string;
  actionUrl?: string | null;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  unreadCount: number;
  notifications: NotificationItem[];
}

export class NotificationService {
  static async list(force: boolean = false, lang?: string): Promise<NotificationsResponse> {
    const query = lang ? `?lang=${encodeURIComponent(lang)}` : "";
    return fetchCachedClient(`/notifications${query}`, { ttlMs: 15_000, force });
  }

  static async markAsRead(id: string, lang?: string): Promise<NotificationsResponse> {
    const query = lang ? `?lang=${encodeURIComponent(lang)}` : "";
    const res = await fetchClient(`/notifications/${id}/read${query}`, {
      method: "PUT",
    });
    invalidateApiCache("/notifications");
    return res;
  }

  static async markAllAsRead(lang?: string): Promise<NotificationsResponse> {
    const query = lang ? `?lang=${encodeURIComponent(lang)}` : "";
    const res = await fetchClient(`/notifications/read-all${query}`, {
      method: "PUT",
    });
    invalidateApiCache("/notifications");
    return res;
  }

  static async dismiss(id: string, lang?: string): Promise<NotificationsResponse> {
    const query = lang ? `?lang=${encodeURIComponent(lang)}` : "";
    const res = await fetchClient(`/notifications/${id}${query}`, {
      method: "DELETE",
    });
    invalidateApiCache("/notifications");
    return res;
  }

  static async clearRead(lang?: string): Promise<NotificationsResponse> {
    const query = lang ? `?lang=${encodeURIComponent(lang)}` : "";
    const res = await fetchClient(`/notifications/read${query}`, {
      method: "DELETE",
    });
    invalidateApiCache("/notifications");
    return res;
  }
}
