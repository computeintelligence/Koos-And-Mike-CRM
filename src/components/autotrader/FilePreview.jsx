import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, FileText, Image as ImageIcon, X, ZoomIn, ZoomOut } from "lucide-react";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

// Shows one invoice or report inside the app: images inline (with zoom),
// PDFs in a frame.
export default function FilePreview({ file, url, onClose }) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [file?.path]);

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
  const zoomBy = (delta) => setZoom((value) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(value + delta).toFixed(2))));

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
          {!isPdf && url && (
            <div className="at-view-zoom">
              <button type="button" onClick={() => zoomBy(-ZOOM_STEP)} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out" title="Zoom out">
                <ZoomOut />
              </button>
              <button type="button" className="at-view-zoom-level" onClick={() => setZoom(1)} title="Reset zoom" aria-label={`Zoom ${Math.round(zoom * 100)} percent, reset`}>
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" onClick={() => zoomBy(ZOOM_STEP)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in" title="Zoom in">
                <ZoomIn />
              </button>
            </div>
          )}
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
            <img
              className="at-view-image"
              src={url}
              alt={file.name}
              style={zoom === 1 ? undefined : { width: `${zoom * 100}%`, maxWidth: "none", maxHeight: "none" }}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
