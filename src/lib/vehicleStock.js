// Stock register calculations mirrored from the dealership stock workbook.
const MS_PER_DAY = 86400000;

const parseDateOnly = (value) => {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const daysInStock = (vehicle) => {
  if (!vehicle?.date_in_stock || vehicle.status === "Sold" || vehicle.status === "Removed") return null;
  const start = parseDateOnly(vehicle.date_in_stock);
  if (!start) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  start.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today - start) / MS_PER_DAY));
};

export const estimatedGross = (vehicle) => (
  vehicle?.price != null && vehicle?.cost_price != null
    ? Number(vehicle.price) - Number(vehicle.cost_price)
    : null
);

export const buildVehicleIssueIndex = (vehicles) => {
  const stockCounts = new Map();
  const vinCounts = new Map();
  vehicles.forEach((vehicle) => {
    if (vehicle.stock_no) stockCounts.set(vehicle.stock_no, (stockCounts.get(vehicle.stock_no) || 0) + 1);
    if (vehicle.vin) vinCounts.set(vehicle.vin, (vinCounts.get(vehicle.vin) || 0) + 1);
  });
  return { stockCounts, vinCounts };
};

export const vehicleIssues = (vehicle, index) => {
  const issues = [];
  if (!vehicle.stock_no) issues.push("Add stock no.");
  else if ((index?.stockCounts?.get(vehicle.stock_no) || 0) > 1) issues.push("Duplicate stock no.");
  if (vehicle.vin && (index?.vinCounts?.get(vehicle.vin) || 0) > 1) issues.push("Duplicate VIN");
  if (!vehicle.date_in_stock || !vehicle.year || !vehicle.make || !vehicle.model || vehicle.mileage == null || vehicle.price == null || !vehicle.status) {
    issues.push("Missing details");
  }
  if (vehicle.status === "Sold" && (!vehicle.date_sold || vehicle.sold_price == null)) issues.push("Add sale details");
  return issues;
};

export const stockSummary = (vehicles) => {
  const index = buildVehicleIssueIndex(vehicles);
  const count = (status) => vehicles.filter((vehicle) => vehicle.status === status).length;
  const available = vehicles.filter((vehicle) => vehicle.status === "Available");
  const sum = (list, key) => list.reduce((total, vehicle) => total + (Number(vehicle[key]) || 0), 0);
  const reserved = count("Reserved");
  const inPrep = count("In Prep");

  return {
    total: vehicles.length,
    available: available.length,
    reserved,
    inPrep,
    sold: count("Sold"),
    removed: count("Removed"),
    currentStock: available.length + reserved + inPrep,
    askingValue: sum(available, "price"),
    costValue: sum(available, "cost_price"),
    estGross: available.reduce((total, vehicle) => total + (estimatedGross(vehicle) || 0), 0),
    aged60: available.filter((vehicle) => (daysInStock(vehicle) || 0) >= 60).length,
    attention: vehicles.filter((vehicle) => vehicleIssues(vehicle, index).length > 0).length,
    issuesById: new Map(vehicles.map((vehicle) => [vehicle.id, vehicleIssues(vehicle, index)])),
  };
};

export const formatRand = (value) => `R ${Number(value || 0).toLocaleString()}`;
