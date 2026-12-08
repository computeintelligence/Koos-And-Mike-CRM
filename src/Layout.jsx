import { PUBLIC_ASSETS } from "@/lib/supabaseUrl";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { createPageUrl } from "./utils";
import {
  LayoutGrid, Users, CheckSquare, Share2,
  LogOut, RefreshCcw, Search, BarChart3,
  ShieldCheck, Megaphone, MessageCircle, Plug, Warehouse, UploadCloud, History
} from "lucide-react";
import { useState, useEffect } from "react";
import { api } from "@/api/supabaseClient";
import { isAdminUser } from "@/lib/admin";
import Avatar from "@/components/premium/Avatar";
import ThemeToggle from "@/components/ThemeToggle";
import MobileNav from "@/components/MobileNav";
import NotificationsBell from "@/components/notifications/NotificationsBell";

const TOP_LEVEL_PAGES = ["Dashboard", "Leads", "WhatsApp", "Tasks", "SocialPosts", "TradeIns", "CarRequests", "Adverts"];

export default function Layout({ children, currentPageName }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [newLeadsCount, setNewLeadsCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const isChildRoute = !TOP_LEVEL_PAGES.includes(currentPageName);

  useEffect(() => {
    api.auth.me().then(setUser).catch(() => {});
    api.entities.Lead.count({ status: "New" })
      .then(setNewLeadsCount)
      .catch(() => {});
  }, []);

  const navigation = [
    { name: "Dashboard", page: "Dashboard", icon: LayoutGrid },
    { name: "Leads", page: "Leads", icon: Users, badge: newLeadsCount },
    { name: "WhatsApp", page: "WhatsApp", icon: MessageCircle },
    { name: "Daily Tasks", page: "Tasks", icon: CheckSquare },
    { name: "Social Posts", page: "SocialPosts", icon: Share2 },
    { name: "Adverts", page: "Adverts", icon: Megaphone },
  ];

  const clientNav = [
    { name: "Trade-In Reviews", page: "TradeIns", icon: RefreshCcw },
    { name: "Car Requests", page: "CarRequests", icon: Search },
  ];

  const adminNav = [
    { name: "Inventory", path: "/Inventory", icon: Warehouse },
    { name: "Auto Trader", path: "/AutoTrader", icon: UploadCloud },
    { name: "Performance Monitor", path: "/AdminPerformance", icon: BarChart3 },
    { name: "Sales Portals", path: "/SalesPortal", icon: ShieldCheck },
    { name: "Audit Log", path: "/AuditLog", icon: History },
    { name: "Integrations", path: "/Integrations", icon: Plug },
  ];

  const handleLogout = () => api.auth.logout();

  // Remounts the current page so it fetches the latest data again, without a
  // full browser reload.
  const handleRefresh = () => {
    setRefreshing(true);
    setRefreshKey((key) => key + 1);
    window.setTimeout(() => setRefreshing(false), 600);
  };

  const firstName = user?.full_name?.split(" ")[0] || user?.email?.split("@")[0] || "?";
  const initials = user?.full_name
    ? user.full_name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase()
    : (user?.email?.charAt(0) || "?").toUpperCase();

  return (
    <div className="km-app">
      {/* ===== Sidebar ===== */}
      <aside className="km-sidebar">
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 700, fontSize: 15, letterSpacing: "-0.2px", color: "var(--sidebar-ink)", padding: 0 }}>
          <img
            src={`${PUBLIC_ASSETS}/km-logo-round.png`}
            alt="Koos & Mike Cars"
            style={{ width: 40, height: 40, objectFit: "contain", filter: "drop-shadow(0 4px 10px rgba(0,0,0,.45))" }}
          />
          <div>
            <div>Koos & Mike Cars</div>
            <small style={{ display: "block", fontWeight: 400, fontSize: "10.5px", color: "var(--mut)", letterSpacing: ".3px" }}>LEAD MANAGEMENT</small>
          </div>
        </div>

        {/* Nav */}
        <nav className="km-nav-scroll">
          {navigation.map(item => {
            const isActive = currentPageName === item.page;
            const Icon = item.icon;
            return (
              <Link
                key={item.page}
                to={createPageUrl(item.page)}
                onClick={() => setSidebarOpen(false)}
                className={`km-nav-item ${isActive ? "active" : ""}`}
              >
                <Icon style={{ width: 18, height: 18, strokeWidth: 1.6 }} />
                <span>{item.name}</span>
                {item.badge != null && item.badge > 0 && (
                  <span className="km-nav-badge">{item.badge}</span>
                )}
              </Link>
            );
          })}

          <div className="km-nav-group-label">Client Submissions</div>
          {clientNav.map(item => {
            const isActive = currentPageName === item.page;
            const Icon = item.icon;
            return (
              <Link
                key={item.page}
                to={createPageUrl(item.page)}
                onClick={() => setSidebarOpen(false)}
                className={`km-nav-item ${isActive ? "active" : ""}`}
              >
                <Icon style={{ width: 18, height: 18, strokeWidth: 1.6 }} />
                <span>{item.name}</span>
              </Link>
            );
          })}

          {isAdminUser(user) && (
            <>
              <div className="km-nav-group-label">Admin Only</div>
              {adminNav.map(item => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    className={`km-nav-item ${isActive ? "active" : ""}`}
                  >
                    <Icon style={{ width: 18, height: 18, strokeWidth: 1.6 }} />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </>
          )}
        </nav>

        {/* User card */}
        {user && (
          <div style={{ marginTop: "auto" }}>
            <div className="km-user-card">
              <Avatar name={user.full_name || user.email || "?"} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{user.full_name || "User"}</b>
                <small>{user.email}</small>
              </div>
              <button onClick={handleLogout} style={{ background: "none", border: 0, cursor: "pointer", color: "var(--sidebar-mut)", padding: 4 }} title="Sign out">
                <LogOut style={{ width: 18, height: 18 }} />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* ===== Main content ===== */}
      <main className="km-content" key={`${location.pathname}-${refreshKey}`} data-page-content>
        {/* Top bar */}
        <div className="km-topbar">
          <div className="km-topbar-brand">
            <span className="km-topbar-logo">
              <img src={`${PUBLIC_ASSETS}/km-logo-round.png`} alt="Koos & Mike Cars" />
            </span>
            <div>
              <b>Koos &amp; Mike</b>
              <small>Lead Management</small>
            </div>
          </div>
          <div className="km-topbar-actions">
            <div className="km-pill km-pill-search">
              <Search style={{ width: 16, height: 16, strokeWidth: 1.6 }} />
              <span>Search…</span>
            </div>
            <button
              type="button"
              className={`km-pill km-topbar-refresh ${refreshing ? "is-spinning" : ""}`}
              onClick={handleRefresh}
              title="Refresh data"
              aria-label="Refresh data"
              aria-busy={refreshing}
            >
              <RefreshCcw style={{ width: 16, height: 16, strokeWidth: 1.7 }} />
            </button>
            <NotificationsBell />
            <div className="km-pill km-topbar-avatar">
              <Avatar name={user?.full_name || user?.email || "?"} size={28} />
              <span className="km-pill-name">{firstName}</span>
              <i className="km-topbar-online" aria-hidden="true" />
            </div>
            <ThemeToggle />
          </div>
        </div>

        {/* Page content */}
        {children}
      </main>

      {/* ===== Mobile navigation (bottom bar + more sheet) ===== */}
      <MobileNav
        navigation={navigation}
        clientNav={clientNav}
        adminNav={adminNav}
        user={user}
        newLeadsCount={newLeadsCount}
        onLogout={handleLogout}
      />
    </div>
  );
}
