import { useNotificationStore } from "../store/notificationStore.js";
import { Icon } from "./Icon.tsx";

const TYPE_STYLES: Record<string, { bg: string; border: string; icon: string }> = {
  info: { bg: "rgba(59, 130, 246, 0.1)", border: "#3b82f6", icon: "info" },
  success: { bg: "rgba(70, 167, 88, 0.1)", border: "#46a758", icon: "play" },
  warning: { bg: "rgba(226, 185, 59, 0.1)", border: "#e2b93b", icon: "help" },
  error: { bg: "rgba(229, 72, 77, 0.1)", border: "#e5484d", icon: "close" },
};

export function NotificationCenter() {
  const { notifications, remove } = useNotificationStore();

  if (notifications.length === 0) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 16,
        right: 16,
        zIndex: 1000,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        pointerEvents: "none",
      }}
    >
      {notifications.map((notification) => (
        <div
          key={notification.id}
          style={{
            pointerEvents: "auto",
            background: TYPE_STYLES[notification.type].bg,
            border: `1px solid ${TYPE_STYLES[notification.type].border}`,
            borderRadius: 8,
            padding: "12px 16px",
            minWidth: 280,
            maxWidth: 400,
            boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
            animation: "slideIn 0.3s ease-out",
            display: "flex",
            alignItems: "flex-start",
            gap: 12,
          }}
        >
          <Icon name={TYPE_STYLES[notification.type].icon as any} style={{ color: TYPE_STYLES[notification.type].border, flexShrink: 0 }} />
          <div style={{ flex: 1, color: "#e8e8e8", fontSize: 13, lineHeight: 1.5 }}>
            {notification.message}
          </div>
          <button
            onClick={() => remove(notification.id)}
            style={{
              background: "transparent",
              border: "none",
              color: "#8b95a5",
              padding: 4,
              cursor: "pointer",
              borderRadius: 4,
              flexShrink: 0,
            }}
          >
            <Icon name="close" />
          </button>
        </div>
      ))}
    </div>
  );
}

export default NotificationCenter;