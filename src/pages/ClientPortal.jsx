import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Car, UserPlus, RefreshCw, Search, Star, ShieldCheck, MessageCircle, ArrowRight, Users, Phone,
} from "lucide-react";
import { api } from "@/api/supabaseClient";
import ClientLayout from "@/components/client/ClientLayout";
import ClientHero from "@/components/client/ClientHero";
import ClientVehicleCard from "@/components/client/ClientVehicleCard";

const TEAM = [
  { name: "Koos", phone: "069 007 4746", wa: "27690074746" },
  { name: "Heino", phone: "078 965 7049", wa: "27789657049" },
  { name: "Jaco", phone: "072 262 9234", wa: "27722629234" },
  { name: "Leandri", phone: "083 422 8153", wa: "27834228153" },
  { name: "Vuyo", phone: "087 894 3405", wa: "27878943405" },
  { name: "Marius", phone: "079 519 7826", wa: "27795197826" },
];

const REVIEWS = [
  { author: "Mandddp", text: "Went to view a car, liked it — collected it, all in 3 hours! Top service, from sales to finance." },
  { author: "Riaan K", text: "Finance was obtained and we drove out with the Ford the same day. I did not think it was possible." },
  { author: "Allan F", text: "Buying a car unseen was daunting, but I am very satisfied. Highly recommend the team." },
];

const RATING_BARS = [
  { stars: 5, pct: 98.5 },
  { stars: 4, pct: 1.5 },
  { stars: 3, pct: 0 },
];

const TILES = [
  { label: "Browse vehicles", hint: "Live stock on the floor", icon: Car, to: "/ClientInventory" },
  { label: "Register interest", hint: "We'll match you", icon: UserPlus, to: "/ClientRegister" },
  { label: "Trade in your car", hint: "Get a fair offer", icon: RefreshCw, to: "/ClientTradeIn" },
  { label: "Request a car", hint: "Can't find it? Ask us", icon: Search, to: "/ClientCarRequest" },
];

export default function ClientPortal() {
  const { data: vehicles = [] } = useQuery({
    queryKey: ["vehicles-public", "featured"],
    queryFn: () => api.entities.Vehicle.filter({ status: "Available" }, "-created_date", 12),
  });

  const featured = vehicles.slice(0, 6);

  return (
    <ClientLayout>
      {/* Hero — rotating showcase of cars and services */}
      <ClientHero vehicles={vehicles} />

      {/* Quick actions */}
      <div className="kc-tiles">
        {TILES.map(({ label, hint, icon: Icon, to }) => (
          <Link key={label} to={to} className="kc-tile">
            <span className="kc-tile-icon"><Icon /></span>
            <span>
              <b>{label}</b>
              <small>{hint}</small>
            </span>
          </Link>
        ))}
      </div>

      {/* Live inventory */}
      <section>
        <div className="kc-sec-head">
          <h2>Fresh on the floor</h2>
          <Link to="/ClientInventory">View all <ArrowRight /></Link>
        </div>

        {vehicles.length === 0 ? (
          <div className="km-card km-empty">
            <div className="km-icon-btn"><Car style={{ width: 20, height: 20, strokeWidth: 1.6 }} /></div>
            New stock is being loaded — check back shortly.
          </div>
        ) : (
          <div className="kc-rail kc-cars">
            {featured.map((vehicle) => <ClientVehicleCard key={vehicle.id} vehicle={vehicle} />)}
          </div>
        )}
      </section>

      {/* Reviews + team */}
      <div className="kc-home-grid">
        <div className="kc-panel">
          <div className="kc-trust">
            <div className="kc-trust-score">
              <b>4.98</b>
              <div className="kc-stars">
                {[1, 2, 3, 4, 5].map((i) => <Star key={i} />)}
              </div>
              <small>325 verified reviews</small>
            </div>
            <div>
              <div className="kc-panel-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <ShieldCheck style={{ width: 13, height: 13, color: "var(--gold)" }} /> Rated on HelloPeter
              </div>
              <div className="kc-bars">
                {RATING_BARS.map(({ stars, pct }) => (
                  <div key={stars} className="kc-bar-row">
                    <span>{stars}★</span>
                    <span className="kc-bar"><i style={{ width: `${pct}%` }} /></span>
                    <span>{pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="kc-reviews" style={{ marginTop: 16 }}>
            {REVIEWS.map((review) => (
              <div key={review.author} className="kc-review">
                <div className="kc-stars">{[1, 2, 3, 4, 5].map((i) => <Star key={i} />)}</div>
                <p>“{review.text}”</p>
                <small>— {review.author}</small>
              </div>
            ))}
          </div>
        </div>

        <div className="kc-panel">
          <div className="kc-panel-title">Talk to our sales team</div>
          <div className="kc-team">
            {TEAM.map((member) => (
              <div key={member.name} className="kc-person">
                <span className="kc-avatar">{member.name[0]}</span>
                <span className="kc-person-info">
                  <b>{member.name}</b>
                  <small>{member.phone}</small>
                </span>
                <span className="kc-person-actions">
                  <a href={`tel:${member.phone.replace(/\s/g, "")}`} aria-label={`Call ${member.name}`}>
                    <Phone />
                  </a>
                  <a className="wa" href={`https://wa.me/${member.wa}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${member.name}`}>
                    <MessageCircle />
                  </a>
                </span>
              </div>
            ))}
          </div>

          <div className="kc-join">
            <div className="kc-join-text">
              <span className="kc-tile-icon"><Users /></span>
              <span>
                <b>Join our WhatsApp group</b>
                <small>New stock and deals, first</small>
              </span>
            </div>
            <a
              className="km-btn-primary"
              href="https://chat.whatsapp.com/FbOqA3UJ0eS6FccdmV7Zdu"
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle style={{ width: 15, height: 15 }} /> Join group
            </a>
          </div>
        </div>
      </div>
    </ClientLayout>
  );
}
