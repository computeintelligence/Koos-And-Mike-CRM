import GlassCard from "@/components/premium/GlassCard";
import { formatRand } from "@/lib/vehicleStock";

const Tile = ({ label, value, hint, accent, money }) => {
  const formatted = money ? formatRand(value) : String(value ?? 0);
  const [currency, ...amount] = formatted.split(" ");
  return (
    <div className={`km-stock-tile ${accent ? "is-accent" : ""}`}>
      <span className="km-stock-label">{label}</span>
      <span className="km-stock-value" title={formatted}>
        {money ? (
          <>
            <span className="km-stock-currency">{currency}</span>
            <span>{amount.join(" ")}</span>
          </>
        ) : (
          formatted
        )}
      </span>
      <span className="km-stock-hint">{hint || ""}</span>
    </div>
  );
};

export default function StockSummary({ summary }) {
  return (
    <GlassCard className="km-stock-summary" style={{ marginBottom: 14 }}>
      <div className="km-stock-grid">
        <Tile label="Current stock" value={summary.currentStock} hint={`${summary.available} available · ${summary.reserved} reserved · ${summary.inPrep} in prep`} />
        <Tile label="Available asking value" value={summary.askingValue} money />
        <Tile label="Available cost value" value={summary.costValue} money />
        <Tile label="Est. gross" value={summary.estGross} money hint="Asking less cost" />
        <Tile label="60+ days" value={summary.aged60} hint="Available stock" accent={summary.aged60 > 0} />
        <Tile label="Needs attention" value={summary.attention} hint="Data checks" accent={summary.attention > 0} />
      </div>
    </GlassCard>
  );
}
