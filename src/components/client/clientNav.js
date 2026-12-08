import { Home, Car, UserPlus, RefreshCw, Search, Radio } from "lucide-react";

// Single source for the client portal menu. `group` places the item in the
// desktop sidebar; the phone sheet lists the same items in order.
export const CLIENT_NAV = [
  { label: "Home", path: "/ClientPortal", icon: Home, group: "Browse" },
  { label: "Vehicles", path: "/ClientInventory", icon: Car, group: "Browse" },
  { label: "Register interest", short: "Register", path: "/ClientRegister", icon: UserPlus, group: "Services" },
  { label: "Trade-in", short: "Trade-In", path: "/ClientTradeIn", icon: RefreshCw, group: "Services" },
  { label: "Request a car", path: "/ClientCarRequest", icon: Search, group: "Services" },
  { label: "Music Station", href: "https://zeno.fm/radio/KM-radio-neog/", icon: Radio, external: true, group: "More" },
];

export const CLIENT_NAV_GROUPS = ["Browse", "Services", "More"];

// The site root renders the client portal home, so it highlights Home too.
export function isClientNavActive(path, pathname) {
  if (path === "/ClientPortal") {
    return pathname === "/" || pathname === path || pathname.startsWith(`${path}/`);
  }
  return pathname === path || pathname.startsWith(`${path}/`);
}
