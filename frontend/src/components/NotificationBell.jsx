import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";

const TYPE_ICON = { ride: "🚗", message: "💬", emergency: "🆘" };

export default function NotificationBell() {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  async function refresh() {
    try {
      const data = await api.listNotifications();
      setNotifications(data);
    } catch {
      // silent — a failed notification poll shouldn't interrupt the app
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    function onClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  async function markAllRead() {
    try {
      await api.markAllNotificationsRead();
      refresh();
    } catch {
      /* ignore */
    }
  }

  async function markOneRead(id) {
    try {
      await api.markNotificationRead(id);
      refresh();
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="notif-bell-container" ref={containerRef}>
      <button className="notif-bell" onClick={() => setOpen((o) => !o)}>
        🔔
        {unreadCount > 0 && <span className="notif-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div className="notif-dropdown-header">
            <span>Notifications</span>
            {unreadCount > 0 && (
              <button className="link-button" onClick={markAllRead}>
                Mark all read
              </button>
            )}
          </div>
          <div className="notif-list">
            {notifications.length === 0 && <p className="muted" style={{ padding: 16 }}>Nothing yet.</p>}
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`notif-item ${n.read ? "" : "notif-unread"} ${n.type === "emergency" ? "notif-emergency" : ""}`}
                onClick={() => !n.read && markOneRead(n.id)}
              >
                <span className="notif-icon">{TYPE_ICON[n.type] || "🔔"}</span>
                <div>
                  <div className="notif-title">{n.title}</div>
                  <div className="notif-body">{n.body}</div>
                  <div className="notif-time">{new Date(n.createdAt).toLocaleTimeString()}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
