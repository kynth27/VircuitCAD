import { create } from "zustand";

export type NotificationType = "info" | "success" | "warning" | "error";

export interface Notification {
  id: string;
  type: NotificationType;
  message: string;
  timeout?: number;
}

interface NotificationState {
  notifications: Notification[];
  add: (notification: Omit<Notification, "id">) => string;
  remove: (id: string) => void;
  clear: () => void;
}

let notificationId = 0;

export const useNotificationStore = create<NotificationState>()((set, get) => ({
  notifications: [],
  add(notification) {
    const id = `notification-${++notificationId}`;
    const newNotification = { ...notification, id };
    set({ notifications: [...get().notifications, newNotification] });
    if (notification.timeout !== 0) {
      setTimeout(() => get().remove(id), notification.timeout ?? 5000);
    }
    return id;
  },
  remove(id) {
    set({ notifications: get().notifications.filter((n) => n.id !== id) });
  },
  clear() {
    set({ notifications: [] });
  },
}));

if (typeof window !== "undefined") {
  (window as any).__LCD_NOTIFICATION_STORE__ = useNotificationStore;
}