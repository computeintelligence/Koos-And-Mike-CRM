import "./client.css";
import { useLayoutEffect } from "react";
import { PUBLIC_ASSETS } from "@/lib/supabaseUrl";
import { MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import ClientTopNav from "@/components/client/ClientTopNav";
import ClientMobileNav from "@/components/client/ClientMobileNav";

const WHATSAPP = "https://wa.me/27640815974";

export default function ClientLayout({ children }) {
  // The client portal is dark only — lock the theme while it is mounted.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.setAttribute("data-theme", "dark");
    return () => {
      if (previous) root.setAttribute("data-theme", previous);
      else root.removeAttribute("data-theme");
    };
  }, []);

  return (
    <div className="km-client km-app">
      <main className="km-content" data-page-content>
        <div className="km-topbar">
          {/* Brand + nav live in one header now that the sidebar is gone */}
          <Link to="/ClientPortal" className="km-topbar-brand" style={{ textDecoration: "none" }}>
            <span className="km-topbar-logo">
              <img src={`${PUBLIC_ASSETS}/km-logo-round.png`} alt="Koos & Mike Cars" />
            </span>
            <div>
              <b>Koos &amp; Mike</b>
              <small>Client Portal</small>
            </div>
          </Link>

          <div className="km-topbar-actions">
            <a
              className="km-pill"
              href={WHATSAPP}
              target="_blank"
              rel="noreferrer"
              aria-label="Chat to us on WhatsApp"
              style={{ textDecoration: "none" }}
            >
              <MessageCircle style={{ width: 17, height: 17, strokeWidth: 1.7 }} />
              <span className="km-pill-name">WhatsApp</span>
            </a>
          </div>

          <ClientTopNav />
        </div>

        {children}
      </main>

      <ClientMobileNav />
    </div>
  );
}
