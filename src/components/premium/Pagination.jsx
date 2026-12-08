import { ChevronLeft, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";

/**
 * Page control used by the Leads table and the inventory grids.
 * Matches the Leads page: previous / page number / next plus a record count.
 */
export default function Pagination({ page, totalPages, onPageChange, from, to, total, itemLabel = "records" }) {
  if (!total) return null;

  return (
    <div
      className="km-pagination"
      style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}
    >
      <button
        className="km-icon-btn"
        onClick={() => onPageChange(Math.max(1, page - 1))}
        disabled={page <= 1}
        aria-label="Previous page"
        style={{ cursor: page <= 1 ? "not-allowed" : "pointer", opacity: page <= 1 ? 0.4 : 1 }}
      >
        <ChevronLeft style={{ width: 16, height: 16 }} />
      </button>
      <span style={{ fontSize: 12, color: "var(--mut)" }}>Page</span>
      <Input
        type="number"
        min={1}
        max={totalPages}
        value={page}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isInteger(v) && v >= 1 && v <= totalPages) onPageChange(v);
        }}
        aria-label="Page number"
        style={{ width: 64, height: 34, textAlign: "center", background: "var(--glass)", border: "1px solid var(--glass-border)", borderRadius: 10, fontSize: 12.5 }}
      />
      <span style={{ fontSize: 12, color: "var(--mut)" }}>of {totalPages}</span>
      <button
        className="km-icon-btn"
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
        aria-label="Next page"
        style={{ cursor: page >= totalPages ? "not-allowed" : "pointer", opacity: page >= totalPages ? 0.4 : 1 }}
      >
        <ChevronRight style={{ width: 16, height: 16 }} />
      </button>
      <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--mut)", whiteSpace: "nowrap" }}>
        Showing {from}–{to} of {total.toLocaleString()} {itemLabel}
      </span>
    </div>
  );
}
