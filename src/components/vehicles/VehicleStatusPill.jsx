export default function VehicleStatusPill({ status }) {
  if (!status) return null;
  return <span className="km-vehicle-pill">{status}</span>;
}
