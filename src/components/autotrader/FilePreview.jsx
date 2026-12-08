import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, FileText, Image as ImageIcon, X } from "lucide-react";

// Shows one invoice or report inside the app: images inline, PDFs in a frame.
export default function FilePreview({ file, url, onClose }) {
  useEffect(() => {
    if (!file) return undefined;
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [file, onClose]);

  if (!file) return null;

  const isPdf = file.type === "application/pdf";

  return createPortal(
    <div className="at-view" role="presentation" onClick={onClose}>
      <div
        className="at-view-dialog"
        role="dialog"
        aria-label={file.name}
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="at-view-head">
          <span className="at-view-icon">{isPdf ? <FileText /> : <ImageIcon />}</span>
          <div className="at-view-title" title={file.name}>{file.name}</div>
          {url && (
            <a className="at-view-open" href={url} target="_blank" rel="noreferrer" title="Open in a new tab">
              <ExternalLink />
            </a>
          )}
          <button type="button" className="at-view-close" onClick={onClose} aria-label="Close preview">
            <X />
          </button>
        </div>
        <div className="at-view-body">
          {!url ? (
            <div className="at-view-empty">This file could not be loaded.</div>
          ) : isPdf ? (
            <iframe className="at-view-pdf" src={url} title={file.name} />
          ) : (
            <img className="at-view-image" src={url} alt={file.name} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
