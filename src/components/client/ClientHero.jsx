import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, BadgeCheck, Car, ChevronLeft, ChevronRight, MessageCircle,
  RefreshCw, Search, ShieldCheck, Star,
} from "lucide-react";
import VehicleImage from "@/components/VehicleImage";
import { formatVehiclePrice } from "@/lib/vehicleOptions";

const WHATSAPP = "https://wa.me/27640815974";
const AUTOPLAY_MS = 7000;
const pad = (value) => String(value).padStart(2, "0");

const CAR_COPY = [
  {
    kicker: "Welcome to the K&M app",
    short: "Welcome",
    tag: "Featured stock",
    title: <>Find your next car,<br /><em>right here.</em></>,
    body: "Browse live stock, register your interest, trade in your car or ask us to source one — everything happens inside the app.",
    cta: { label: "Browse vehicles", to: "/ClientInventory" },
  },
  {
    kicker: "Just landed",
    short: "Just landed",
    tag: "Just landed",
    title: <>New arrivals,<br /><em>before anyone else.</em></>,
    body: "Every car is checked, photographed and priced the moment it reaches the floor — then it lands here first.",
    cta: { label: "Browse vehicles", to: "/ClientInventory" },
  },
  {
    kicker: "Finance in-house",
    short: "Finance",
    tag: "Finance available",
    title: <>One team,<br /><em>from first look to keys.</em></>,
    body: "Finance, trade-in and paperwork are all arranged under one roof, so you can drive away sooner.",
    cta: { label: "Register interest", to: "/ClientRegister" },
  },
];

const SERVICE_SLIDES = [
  {
    kind: "service",
    key: "trade-in",
    kicker: "Trade-in service",
    short: "Trade-in",
    title: <>Your car is worth<br /><em>more than a trade.</em></>,
    body: "Send us the details and we'll come back with a fair, no-obligation offer — settled and swapped in one visit.",
    cta: { label: "Value my trade-in", to: "/ClientTradeIn" },
    icon: RefreshCw,
    note: "No obligation · Settlement handled",
    points: [
      { icon: BadgeCheck, label: "Fair, market-related offer" },
      { icon: ShieldCheck, label: "Settlement and paperwork handled" },
    ],
  },
  {
    kind: "service",
    key: "sourcing",
    kicker: "Vehicle sourcing",
    short: "Sourcing",
    title: <>Can't find it?<br /><em>We'll source it.</em></>,
    body: "Tell us the car you're after — spec, budget, colour — and our buyers will track one down for you.",
    cta: { label: "Request a car", to: "/ClientCarRequest" },
    icon: Search,
    note: "Nationwide search · No fee to ask",
    points: [
      { icon: Car, label: "Access to dealer networks" },
      { icon: BadgeCheck, label: "Inspected before you commit" },
    ],
  },
];

const INTRO_POINTS = [
  { icon: Car, label: "Live stock, updated daily" },
  { icon: ShieldCheck, label: "Finance arranged in-house" },
];

function CarVisual({ slide }) {
  const { vehicle } = slide;
  const title = vehicle.title || [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ");
  const specs = [
    vehicle.mileage ? `${Number(vehicle.mileage).toLocaleString()} km` : null,
    vehicle.transmission,
    vehicle.fuel,
  ].filter(Boolean);

  return (
    <Link to={`/ClientInventory/${vehicle.id}`} className="kc-stage-car" aria-label={`View ${title}`}>
      <div className="kc-stage-car-media">
        <VehicleImage src={vehicle.images?.[0]} alt={title} />
        <span className="kc-stage-tag">{slide.tag || slide.kicker}</span>
        <span className="kc-stage-car-go" aria-hidden="true"><ArrowRight /></span>
      </div>
      <div className="kc-stage-car-body">
        <div className="kc-stage-car-info">
          <b>{title}</b>
          <small>{specs.join(" · ") || vehicle.stand || "In stock"}</small>
        </div>
        <span className="kc-stage-price">{formatVehiclePrice(vehicle.price)}</span>
      </div>
    </Link>
  );
}

function ServiceVisual({ slide }) {
  const Icon = slide.icon || Car;
  const points = slide.points || INTRO_POINTS;

  return (
    <div className="kc-stage-service">
      <span className="kc-stage-orb"><Icon /></span>
      <div className="kc-stage-points">
        {points.map(({ icon: PointIcon, label }) => (
          <span key={label} className="kc-stage-point"><PointIcon />{label}</span>
        ))}
      </div>
      <span className="kc-stage-note">{slide.note || "Koos & Mike Cars · Client portal"}</span>
    </div>
  );
}

export default function ClientHero({ vehicles = [] }) {
  const slides = useMemo(() => {
    const cars = vehicles.slice(0, 3).map((vehicle, i) => ({
      kind: "car",
      key: vehicle.id || `car-${i}`,
      vehicle,
      ...CAR_COPY[i],
    }));

    if (!cars.length) {
      cars.push({ kind: "intro", key: "intro", ...CAR_COPY[0], icon: Car });
    }

    return [...cars, ...SERVICE_SLIDES];
  }, [vehicles]);

  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStart = useRef(null);

  useEffect(() => {
    setIndex((current) => (current >= count ? 0 : current));
  }, [count]);

  useEffect(() => {
    if (paused || count < 2) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = setTimeout(() => setIndex((current) => (current + 1) % count), AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [index, paused, count]);

  const go = useCallback((delta) => {
    setIndex((current) => ((current + delta) % count + count) % count);
  }, [count]);

  const slide = slides[index];

  const onTouchStart = (event) => {
    touchStart.current = event.touches[0]?.clientX ?? null;
  };

  const onTouchEnd = (event) => {
    if (touchStart.current == null) return;
    const delta = (event.changedTouches[0]?.clientX ?? touchStart.current) - touchStart.current;
    touchStart.current = null;
    if (Math.abs(delta) > 45) go(delta < 0 ? 1 : -1);
  };

  return (
    <section
      className={`kc-stage${paused ? " is-paused" : ""}`}
      aria-roledescription="carousel"
      aria-label="Featured cars and services"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <span className="kc-stage-sheen" aria-hidden="true" />

      <div className="kc-stage-body">
        <div
          key={`copy-${slide.key}`}
          className="kc-stage-copy"
          role="group"
          aria-roledescription="slide"
          aria-label={`${index + 1} of ${count}`}
        >
          <div className="kc-eyebrow kc-stage-eyebrow">{slide.kicker}</div>
          <h1>{slide.title}</h1>
          <p>{slide.body}</p>

          <div className="kc-hero-actions kc-stage-actions">
            <Link to={slide.cta.to} className="km-btn-primary">
              {slide.cta.label} <ArrowRight />
            </Link>
            <a className="km-btn-secondary" href={WHATSAPP} target="_blank" rel="noreferrer">
              <MessageCircle /> Chat to us
            </a>
          </div>

          <div className="kc-hero-meta kc-stage-meta">
            <span><Star /> <b>4.98</b> from 325 reviews</span>
            <span><ShieldCheck /> Finance arranged in-house</span>
          </div>
        </div>

        <div key={`visual-${slide.key}`} className="kc-stage-visual">
          {slide.kind === "car" ? <CarVisual slide={slide} /> : <ServiceVisual slide={slide} />}
        </div>
      </div>

      <div className="kc-stage-foot">
        <div className="kc-stage-progress" aria-hidden="true">
          <i key={`progress-${index}`} style={{ animationDuration: `${AUTOPLAY_MS}ms` }} />
        </div>

        <div className="kc-stage-dots">
          {slides.map((entry, i) => (
            <button
              key={entry.key}
              type="button"
              className={`kc-stage-dot${i === index ? " active" : ""}`}
              onClick={() => setIndex(i)}
              aria-label={`Show slide ${i + 1}: ${entry.kicker}`}
              aria-current={i === index ? "true" : undefined}
            >
              <span className="kc-dot-full">{entry.kicker}</span>
              <span className="kc-dot-short">{entry.short || entry.kicker}</span>
            </button>
          ))}
        </div>

        <div className="kc-stage-arrows">
          <button type="button" onClick={() => go(-1)} aria-label="Previous slide">
            <ChevronLeft />
          </button>
          <span className="kc-stage-count">{pad(index + 1)}<i>/</i>{pad(count)}</span>
          <button type="button" onClick={() => go(1)} aria-label="Next slide">
            <ChevronRight />
          </button>
        </div>
      </div>
    </section>
  );
}
