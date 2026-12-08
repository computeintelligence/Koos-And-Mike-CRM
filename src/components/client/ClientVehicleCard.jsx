import { Link } from "react-router-dom";
import VehicleImage from "@/components/VehicleImage";
import { formatVehiclePrice } from "@/lib/vehicleOptions";

const MILEAGE_RE = /^\d[\d\s,.]*\s*km$/i;

export default function ClientVehicleCard({ vehicle }) {
  const raw = vehicle.title || [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ");
  // Titles are stored as "2023 | MAKE | MODEL | 60,000 km" — split them so the
  // year and mileage can sit in the spec row instead of shouting in the title.
  const segments = raw.split("|").map((part) => part.trim()).filter(Boolean);
  const year = segments.find((part) => /^\d{4}$/.test(part)) || vehicle.year || "";
  const mileage = vehicle.mileage
    ? Number(vehicle.mileage).toLocaleString()
    : (segments.find((part) => MILEAGE_RE.test(part)) || "").replace(/\s*km$/i, "");
  const title = segments.filter((part) => part !== year && !MILEAGE_RE.test(part)).join(" ") || raw;
  const specs = [mileage && `${mileage} km`, vehicle.transmission, vehicle.fuel].filter(Boolean);
  const price = vehicle.price ? formatVehiclePrice(vehicle.price) : "";

  return (
    <Link to={`/ClientInventory/${vehicle.id}`} className="kc-car">
      <div className="kc-car-media">
        <VehicleImage src={vehicle.images?.[0]} alt={title} />
        {vehicle.status && vehicle.status !== "Available" && (
          <span className="kc-car-tag">{vehicle.status}</span>
        )}
        {vehicle.finance_available ? <span className="kc-car-finance">Finance</span> : null}
      </div>

      <div className="kc-car-body">
        <div className="kc-car-title">{title}</div>
        <div className="kc-car-specs">
          <div className="kc-car-specs-left">
            {year && <span className="kc-car-year">{year}</span>}
            {specs.map((spec) => <span key={spec}>{spec}</span>)}
          </div>
          {price ? <span className="kc-car-amount">{price}</span> : null}
        </div>
      </div>
    </Link>
  );
}
