// Shared options for the admin vehicle + inventory pages.
export const STANDS = ["Stand 1", "Stand 2", "Stand 3", "Detailing Workshop", "Dekra"];
export const STATUSES = ["Available", "Reserved", "In Prep", "Sold", "Removed"];
export const TRANSMISSIONS = ["Automatic", "Manual", "Other"];
export const FUELS = ["Petrol", "Diesel", "Hybrid", "Electric", "Other"];

export const formatVehiclePrice = (price) => (price ? `R ${price.toLocaleString()}` : "Price on Request");
