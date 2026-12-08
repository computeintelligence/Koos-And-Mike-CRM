import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, MessageCircle, RefreshCcw, Search, UploadCloud, Users } from "lucide-react";
import { api } from "@/api/supabaseClient";
import { useToast } from "@/components/ui/use-toast";

const ICONS = {
  lead: Users,
  whatsapp: MessageCircle,
  trade_in: RefreshCcw,
  car_request: Search,
  autotrader: UploadCloud,
};

const timeAgo = (iso) => {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(iso).toLocaleDateString("en-ZA", { day: "numeric", month: "short" });
};

// The app-wide notification bar: unread badge on the bell, a glass panel of
// real events (leads, WhatsApp, trade-ins, Auto Trader reminders) and a live
// badge whenever a new one lands.
export default function NotificationsBell() {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  const refreshCount = () => {
    api.entities.Notification.count({ read_at: null }).then(setUnread).catch(() => {});
  };

  const load = () => {
    api.entities.Notification.list("-created_at", 40).then(setItems).catch(() => {});
    refreshCount();
  };

  useEffect(() => {
    load();
  }, []);

  // Live: every event the database records shows up without a refresh.
  useEffect(() => {
    const unsubscribe = api.entities.Notification.subscribe((event) => {
      if (!event.data?.id) return;
      const item = event.data;
      if (event.type === "insert") {
        setItems((prev) => (prev.some((row) => row.id === item.id) ? prev : [item, ...prev].slice(0, 40)));
        refreshCount();
        if (item.type !== "autotrader") {
          toast({ title: item.title, description: item.body, duration: 8000 });
        }
      } else if (event.type === "update") {
        setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, ...item } : row)));
        refreshCount();
      } else if (event.type === "delete") {
        setItems((prev) => prev.filter((row) => row.id !== item.id));
        refreshCount();
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const markRead = (item) => {
    if (item.read_at) return;
    const stamp = new Date().toISOString();
    setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, read_at: stamp } : row)));
    setUnread((count) => Math.max(0, count - 1));
    api.entities.Notification.update(item.id, { read_at: stamp }).catch(() => {});
  };

  const openItem = (item) => {
    markRead(item);
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  const markAll = async () => {
    const stamp = new Date().toISOString();
    setItems((prev) => prev.map((item) => (item.read_at ? item : { ...item, read_at: stamp })));
    setUnread(0);
    // Clears every unread row, not only the ones loaded in the panel: older
    // notifications outside the list would otherwise stay unread and bring the
    // badge back the next time the bell loads.
    await api.entities.Notification.updateWhere({ read_at: null }, { read_at: stamp }).catch(() => {});
    refreshCount();
  };

  return (
    <div className="ntf" ref={wrapRef}>
      <button
        type="button"
        className="km-pill km-topbar-bell"
        onClick={() => {
          if (!open) load();
          setOpen(!open);
        }}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
      >
        <Bell style={{ width: 17, height: 17, strokeWidth: 1.7 }} />
        {unread > 0 && <span className="ntf-badge">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <div className="ntf-panel" role="dialog" aria-label="Notifications">
          <div className="ntf-head">
            <b>Notifications</b>
            {unread > 0 && (
              <button type="button" className="ntf-mark-all" onClick={markAll}>
                <CheckCheck /> Mark all read
              </button>
            )}
          </div>
          <div className="ntf-list">
            {items.length === 0 ? (
              <div className="ntf-empty">You&rsquo;re all caught up.</div>
            ) : (
              items.map((item) => {
                const Icon = ICONS[item.type] || Bell;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`ntf-item ${item.read_at ? "" : "unread"}`}
                    onClick={() => openItem(item)}
                  >
                    <span className={`ntf-icon ${item.type}`}><Icon /></span>
                    <span className="ntf-body">
                      <span className="ntf-title">{item.title}</span>
                      {item.body && <span className="ntf-text">{item.body}</span>}
                      <span className="ntf-time">{timeAgo(item.created_at)}</span>
                    </span>
                    {!item.read_at && <span className="ntf-dot" aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
