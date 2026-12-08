import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/api/supabaseClient";
import { Car, Star, ShieldCheck, MessageCircle } from "lucide-react";
import ClientLayout from "@/components/client/ClientLayout";

export default function ClientLogin() {
  const navigate = useNavigate();

  useEffect(() => {
    // If already logged in, redirect to client portal
    api.auth.isAuthenticated().then((authed) => {
      if (authed) {
        window.location.href = "/ClientPortal";
      }
    });
  }, []);

  const handleLogin = () => {
    navigate("/Login?redirect=/ClientPortal");
  };

  return (
    <ClientLayout>
      <div style={{ maxWidth: 460, margin: "24px auto 0" }}>
        <div className="kc-panel" style={{ textAlign: "center", padding: "30px 24px" }}>
          <div className="kc-success-orb" style={{ marginBottom: 14 }}>
            <Car style={{ width: 28, height: 28 }} />
          </div>

          <div className="kc-eyebrow" style={{ justifyContent: "center" }}>
            <Star /> Trusted by thousands of South Africans
          </div>

          <h1 style={{ margin: "10px 0 8px", fontSize: 28, fontWeight: 650, letterSpacing: "-.8px", color: "var(--ink)" }}>
            Welcome to the<br /><span style={{ color: "var(--gold)" }}>Client Portal</span>
          </h1>

          <p style={{ margin: "0 0 22px", fontSize: 13, lineHeight: 1.65, color: "var(--mut)" }}>
            Sign in or create a free account to browse our vehicles, register your interest,
            submit a trade-in, or request a specific vehicle.
          </p>

          <button className="km-btn-primary" onClick={handleLogin} style={{ width: "100%", height: 46, justifyContent: "center", fontSize: 14 }}>
            <ShieldCheck style={{ width: 16, height: 16 }} /> Sign in / Create account
          </button>

          <p style={{ margin: "14px 0 0", fontSize: 11, lineHeight: 1.6, color: "var(--mut)" }}>
            By signing in you agree to our terms of service.<br />
            This portal is for customers only.
          </p>
        </div>

        <div className="kc-tiles" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", marginTop: 12 }}>
          {[
            { icon: Car, label: "Browse vehicles" },
            { icon: MessageCircle, label: "Trade-in" },
            { icon: Star, label: "Request a car" },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="kc-tile" style={{ flexDirection: "column", textAlign: "center", gap: 8 }}>
              <span className="kc-tile-icon"><Icon /></span>
              <b>{label}</b>
            </div>
          ))}
        </div>
      </div>
    </ClientLayout>
  );
}
