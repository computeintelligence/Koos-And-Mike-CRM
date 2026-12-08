import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, FileText, ShieldCheck } from "lucide-react";
import { CLIENT_NAV, isClientNavActive } from "@/components/client/clientNav";

// Legal pages sit at the end of the header row.
const LEGAL_NAV = [
  { label: "Privacy", path: "/ClientPrivacy", icon: ShieldCheck },
  { label: "Terms", path: "/ClientTerms", icon: FileText },
];

// Desktop header nav — the client portal's replacement for the old sidebar.
export default function ClientTopNav() {
  const { pathname } = useLocation();

  return (
    <nav className="kc-topnav" aria-label="Client portal">
      {[...CLIENT_NAV, ...LEGAL_NAV].map((item) => {
        const Icon = item.icon;
        const active = item.path ? isClientNavActive(item.path, pathname) : false;
        const content = (
          <>
            <Icon />
            <span>{item.short || item.label}</span>
            {item.external && <ArrowUpRight style={{ width: 12, height: 12, opacity: .55 }} />}
          </>
        );

        return item.external ? (
          <a
            key={item.label}
            className="kc-topnav-link"
            href={item.href}
            target="_blank"
            rel="noreferrer"
          >
            {content}
          </a>
        ) : (
          <Link
            key={item.label}
            to={item.path}
            className={`kc-topnav-link${active ? " active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
