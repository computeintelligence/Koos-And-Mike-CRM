import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/supabaseClient";
import {
  ArrowLeft, Car, MessageCircle, Phone, CheckCircle2, ChevronRight,
} from "lucide-react";
import ClientLayout from "@/components/client/ClientLayout";
import VehicleImage from "@/components/VehicleImage";
import { formatVehiclePrice } from "@/lib/vehicleOptions";

const WHATSAPP = "27640815974";

export default function ClientVehicle() {
  const { id } = useParams();
  const [active, setActive] = useState(0);

  const { data: vehicle, isLoading } = useQuery({
    queryKey: ["vehicles-public", "detail", id],
    queryFn: () => api.entities.Vehicle.get(id),
  });

  useEffect(() => setActive(0), [id]);

  if (isLoading) {
    return (
      <ClientLayout>
        <div style={{ display: "flex", justifyContent: "center", padding: "80px 0" }}>
          <div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" />
        </div>
      </ClientLayout>
    );
  }

  if (!vehicle) {
    return (
      <ClientLayout>
        <div style={{ marginBottom: 14 }}>
          <Link to="/ClientInventory" className="km-chip" style={{ textDecoration: "none" }}>
            <ArrowLeft style={{ width: 15, height: 15 }} /> Back to vehicles
          </Link>
        </div>
        <div className="km-card km-empty">
          <div className="km-icon-btn"><Car style={{ width: 20, height: 20, strokeWidth: 1.6 }} /></div>
          This vehicle is no longer listed. Browse the rest of our stock.
        </div>
      </ClientLayout>
    );
  }

  const title = vehicle.title || [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ");
  const images = vehicle.images?.length ? vehicle.images : [];
  const currentImage = images[active] || images[0];

  const specs = [
    { label: "Year", value: vehicle.year },
    { label: "Mileage", value: vehicle.mileage != null ? `${Number(vehicle.mileage).toLocaleString()} km` : null },
    { label: "Colour", value: vehicle.colour },
    { label: "Transmission", value: vehicle.transmission },
    { label: "Fuel", value: vehicle.fuel },
    { label: "Stand", value: vehicle.stand },
    { label: "Stock no.", value: vehicle.stock_no },
    { label: "Finance", value: vehicle.finance_available ? "Available" : "On request" },
  ].filter((spec) => spec.value !== null && spec.value !== undefined && spec.value !== "");

  const whatsappHref = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
    `Hi! I'm interested in the ${title}${vehicle.stock_no ? ` (Stock ${vehicle.stock_no})` : ""}. Please send me more details.`,
  )}`;
  const registerHref = `/ClientRegister?car=${encodeURIComponent(title)}`;

  return (
    <ClientLayout>
      <div style={{ marginBottom: 14 }}>
        <Link to="/ClientInventory" className="km-chip" style={{ textDecoration: "none" }}>
          <ArrowLeft style={{ width: 15, height: 15 }} /> Back to vehicles
        </Link>
      </div>

      <section className="kc-hero" style={{ marginTop: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div className="kc-eyebrow">
            <Car /> {vehicle.stand || "In stock"}
            {vehicle.stock_no ? <> · Stock {vehicle.stock_no}</> : null}
          </div>
          <h1 style={{ fontSize: "clamp(23px, 3vw, 30px)" }}>{title}</h1>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
            {vehicle.status && <span className="km-vehicle-pill">{vehicle.status}</span>}
            {vehicle.finance_available && (
              <span className="km-chip" style={{ cursor: "default" }}>
                <CheckCircle2 style={{ width: 13, height: 13, color: "var(--gold)" }} /> Finance available
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="kc-detail">
        <div>
          <div className="kc-gallery">
            <div className="kc-gallery-main">
              <VehicleImage src={currentImage} alt={title} />
            </div>
            {images.length > 1 && (
              <div className="kc-thumbs">
                {images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    className={`kc-thumb ${index === active ? "active" : ""}`}
                    onClick={() => setActive(index)}
                    aria-label={`Photo ${index + 1}`}
                  >
                    <VehicleImage src={image} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="kc-panel" style={{ marginTop: 14 }}>
            <div className="kc-panel-title">Vehicle details</div>
            <div className="kc-specs">
              {specs.map((spec) => (
                <div key={spec.label} className="kc-spec">
                  <span>{spec.label}</span>
                  <b>{spec.value}</b>
                </div>
              ))}
            </div>
          </div>

          {vehicle.description && (
            <div className="kc-panel">
              <div className="kc-panel-title">About this vehicle</div>
              <p className="kc-desc">{vehicle.description}</p>
            </div>
          )}
        </div>

        <aside>
          <div className="kc-panel kc-buy">
            <div className="kc-price">
              {formatVehiclePrice(vehicle.price)}
              <small>{vehicle.price ? "Asking price" : "Contact us for pricing"}</small>
            </div>

            <div className="kc-cta-stack" style={{ marginTop: 16 }}>
              <a className="kc-wa" href={whatsappHref} target="_blank" rel="noreferrer">
                <MessageCircle /> WhatsApp about this car
              </a>
              <Link className="km-btn-primary" to={registerHref}>
                <ChevronRight style={{ width: 16, height: 16 }} /> Enquire now
              </Link>
              <a className="km-btn-secondary" href={`tel:+${WHATSAPP}`}>
                <Phone style={{ width: 16, height: 16 }} /> Call 069 549 8731
              </a>
            </div>

            <p className="kc-note">
              Finance available subject to approval. Trade-ins welcome — ask us for a valuation.
            </p>
          </div>
        </aside>
      </div>
    </ClientLayout>
  );
}
