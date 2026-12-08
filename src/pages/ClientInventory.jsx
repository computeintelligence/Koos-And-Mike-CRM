import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/supabaseClient";
import { Car, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import ClientLayout from "@/components/client/ClientLayout";
import ClientVehicleCard from "@/components/client/ClientVehicleCard";
import EmptyState from "@/components/premium/EmptyState";
import Pagination from "@/components/premium/Pagination";
import MakeFilter from "@/components/client/MakeFilter";

const PAGE_SIZE = 100;

export default function ClientInventory() {
  const [search, setSearch] = useState("");
  const [make, setMake] = useState("All");
  const [page, setPage] = useState(1);

  const { data: vehicles = [], isLoading } = useQuery({
    queryKey: ["vehicles-public", "all"],
    queryFn: () => api.entities.Vehicle.filter({ status: "Available" }, "-created_date", 500),
  });

  // Make categories built from the live stock, alphabetical for the menu.
  const makes = useMemo(() => {
    const seen = new Map();
    vehicles.forEach((vehicle) => {
      const name = (vehicle.make || "").trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (!seen.has(key)) seen.set(key, name);
    });
    return [...seen.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  }, [vehicles]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return vehicles.filter((vehicle) => {
      const matchesTerm = !term || [vehicle.title, vehicle.make, vehicle.model, vehicle.stock_no]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
      const matchesMake = make === "All" || (vehicle.make || "").trim().toLowerCase() === make.toLowerCase();
      return matchesTerm && matchesMake;
    });
  }, [vehicles, search, make]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedVehicles = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search, make]);

  return (
    <ClientLayout>
      <section className="kc-hero">
        <div>
          <div className="kc-eyebrow"><Car /> Live stock</div>
          <h1>Vehicles</h1>
          <p>Every vehicle below is on our floor right now. Tap a car to see the full details and enquire.</p>
        </div>
        <div className="kc-hero-actions">
          <span className="km-chip" style={{ cursor: "default" }}>
            {vehicles.length} available
          </span>
        </div>
      </section>

      <div className="kc-filters">
        <div className="kc-search">
          <Search />
          <Input
            placeholder="Search make, model or stock number…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search vehicles"
          />
        </div>

        <MakeFilter makes={makes} value={make} onChange={setMake} />

        <span className="kc-count">{filtered.length} vehicle{filtered.length === 1 ? "" : "s"}</span>
      </div>

      {isLoading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
          <div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Car style={{ width: 20, height: 20, strokeWidth: 1.6 }} />}
          message="No vehicles match that search. Try another make or model."
          actionLabel="Clear filters"
          onAction={() => { setSearch(""); setMake("All"); }}
        />
      ) : (
        <>
          <div className="kc-cars">
            {pagedVehicles.map((vehicle) => <ClientVehicleCard key={vehicle.id} vehicle={vehicle} />)}
          </div>
          <Pagination
            page={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            from={(safePage - 1) * PAGE_SIZE + 1}
            to={Math.min(safePage * PAGE_SIZE, filtered.length)}
            total={filtered.length}
            itemLabel="vehicles"
          />
        </>
      )}
    </ClientLayout>
  );
}
