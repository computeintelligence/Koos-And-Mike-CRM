import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

/**
 * Compact make filter for the client inventory.
 * Deliberately a plain inline dropdown (no portal) so it opens and stays open
 * on every device and inside the preview frame.
 */
export default function MakeFilter({ makes, value, onChange }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const pick = (next) => {
    onChange(next);
    setOpen(false);
  };

  const options = ["All", ...makes];

  return (
    <div className="kc-make" ref={rootRef}>
      <button
        type="button"
        className={`kc-make-trigger ${open ? "open" : ""}`}
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Filter by make"
      >
        <span>{value === "All" ? "All makes" : value}</span>
        <ChevronDown />
      </button>

      {open && (
        <div className="kc-make-panel" role="listbox">
          {options.map((option) => {
            const active = option === value;
            return (
              <button
                type="button"
                key={option}
                role="option"
                aria-selected={active}
                className={`kc-make-option ${active ? "active" : ""}`}
                onClick={() => pick(option)}
              >
                <span>{option === "All" ? "All makes" : option}</span>
                {active && <Check />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
