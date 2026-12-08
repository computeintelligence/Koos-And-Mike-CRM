import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/api/supabaseClient";
import { formatVehiclePrice } from "@/lib/vehicleOptions";
import { PUBLIC_ASSETS } from "@/lib/supabaseUrl";
import {
  ArrowLeft, ArrowRight, BadgeCheck, Car, Eye, EyeOff, KeyRound,
  Lock, ShieldCheck,
} from "lucide-react";
import "./login.css";

// The admin portal uses a single shared password, so the account behind it is
// fixed and staff never have to type an email address.
const ADMIN_EMAIL = "blaqtelecoms@gmail.com";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get("redirect");

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [feature, setFeature] = useState(null);
  const passwordRef = useRef(null);

  // Pull a current vehicle photo for the hero so the page always shows live stock.
  useEffect(() => {
    let active = true;
    api.entities.Vehicle.list("-created_date", 12)
      .then((rows) => {
        const vehicle = (rows || []).find((row) => row.images?.[0]);
        if (!active || !vehicle) return;
        setFeature({
          src: vehicle.images[0],
          title: [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" "),
          meta: [
            vehicle.mileage ? `${Number(vehicle.mileage).toLocaleString()} km` : null,
            vehicle.transmission,
            vehicle.fuel,
          ].filter(Boolean).join(" · "),
          price: formatVehiclePrice(vehicle.price),
        });
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!password) return;
    setLoading(true);
    try {
      await login(ADMIN_EMAIL, password);
      navigate(redirect || "/Dashboard", { replace: true });
    } catch {
      setError("That password isn't right. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="km-signin">
      <section className="km-signin-hero">
        {feature?.src && (
          <img
            className="km-signin-photo"
            src={feature.src}
            alt={feature.title}
            onError={() => setFeature(null)}
          />
        )}
        <div className="km-signin-scrim" aria-hidden="true" />

        <header className="km-signin-brand">
          <img
            className="km-signin-logo"
            src={`${PUBLIC_ASSETS}/km-logo-round.png`}
            alt="Koos & Mike Cars"
          />
          <span className="km-signin-brandtext">
            <b>Koos &amp; Mike Cars</b>
            <small>Dealer management</small>
          </span>
        </header>

        <div className="km-signin-hero-copy">
          <span className="km-signin-eyebrow">Admin portal</span>
          <h1>Run the showroom,<br /><em>beautifully.</em></h1>
          <p>
            Leads, stock, finance and your team in one calm workspace, built for the
            Koos &amp; Mike floor.
          </p>
          <ul className="km-signin-points">
            <li><BadgeCheck /> Live stock, updated daily</li>
            <li><ShieldCheck /> Finance arranged in-house</li>
            <li><Car /> Every enquiry in one place</li>
          </ul>
        </div>

        <footer className="km-signin-hero-foot">
          {feature ? (
            <div className="km-signin-feature">
              <span className="km-signin-feature-tag">Featured stock</span>
              <div className="km-signin-feature-copy">
                <b>{feature.title}</b>
                {feature.meta && <small>{feature.meta}</small>}
              </div>
              <span className="km-signin-feature-price">{feature.price}</span>
            </div>
          ) : <span />}
          <span className="km-signin-loc">Vanderbijlpark · koosandmike.co.za</span>
        </footer>
      </section>

      <section className="km-signin-panel">
        <div className="km-signin-panel-top">
          <Link to="/" className="km-signin-back"><ArrowLeft /> Back to site</Link>
        </div>

        <div className="km-signin-card">
          <span className="km-signin-badge"><Lock /> Secure staff access</span>
          <h2>Welcome back</h2>
          <p className="km-signin-sub">Enter your admin password to open the dashboard.</p>

          <form onSubmit={handleSubmit} className="km-signin-form">
            <label htmlFor="admin-password">Password</label>
            <div className="km-signin-field" onClick={() => passwordRef.current?.focus()}>
              <KeyRound className="km-signin-field-icon" />
              <input
                ref={passwordRef}
                id="admin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(""); }}
                required
              />
              <button
                type="button"
                className="km-signin-eye"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>

            {error && <p className="km-signin-error">{error}</p>}

            <button type="submit" className="km-signin-submit" disabled={loading || !password}>
              {loading ? "Signing in…" : <>Sign in <ArrowRight /></>}
            </button>
          </form>

          <p className="km-signin-note">
            Authorised Koos &amp; Mike staff only. Lost the password? Ask the dealer
            principal to reset it.
          </p>
        </div>

        <p className="km-signin-foot">© 2026 Koos &amp; Mike Cars · Staff &amp; admin portal</p>
      </section>
    </div>
  );
}
