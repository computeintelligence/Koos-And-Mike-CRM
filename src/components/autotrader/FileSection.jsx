import { useRef, useState } from "react";
import { Download, Eye, FileText, Image as ImageIcon, Loader2, Plus, Trash2, UploadCloud, ZoomIn } from "lucide-react";
import GlassCard from "@/components/premium/GlassCard";
import FilePreview from "@/components/autotrader/FilePreview";
import { formatFileSize } from "@/lib/autotraderFiles";

// One upload slot: edited photos render as a thumbnail grid, invoices and
// reports as a document list. Files are already stored; this only shows them.
export default function FileSection({
  title,
  hint,
  icon: Icon,
  accept,
  files = [],
  urls = {},
  variant = "documents",
  busy,
  onUpload,
  onRemove,
  onDownloadAll,
}) {
  const inputRef = useRef(null);
  const [pending, setPending] = useState(null);
  const [preview, setPreview] = useState(null);
  const pick = () => inputRef.current?.click();
  const acceptFiles = (list) => {
    const picked = Array.from(list || []);
    if (picked.length) onUpload(picked);
  };
  const remove = (file) => {
    setPending(null);
    onRemove(file);
  };

  return (
    <GlassCard
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        acceptFiles(event.dataTransfer.files);
      }}
    >
      <div className="at-section-head">
        <span className="at-section-icon"><Icon /></span>
        <div className="at-section-body">
          <div className="at-section-title">{title}</div>
          <div className="at-section-hint">{hint}</div>
        </div>
        <span className="at-count">{files.length}</span>
        {files.length > 0 && (
          <button type="button" className="km-btn-secondary at-add" onClick={onDownloadAll} disabled={busy} title="Download every file in this section">
            {busy ? <Loader2 className="at-spin" /> : <Download />} Download all
          </button>
        )}
        <button type="button" className="km-btn-secondary at-add" onClick={pick} disabled={busy}>
          {busy ? <Loader2 className="at-spin" /> : <Plus />} Add
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple
          hidden
          onChange={(event) => {
            acceptFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {files.length === 0 ? (
        <button type="button" className="at-drop" onClick={pick} disabled={busy}>
          <UploadCloud />
          <span>{busy ? "Uploading…" : "Drop files here or click to browse"}</span>
        </button>
      ) : variant === "photos" ? (
        <div className="at-photos">
          {files.map((file) => (
            <div key={file.path} className="at-photo">
              <button type="button" className="at-photo-open" onClick={() => setPreview(file)} aria-label={`Preview ${file.name}`} title="Click to preview">
                {urls[file.thumb] || urls[file.path] ? (
                  <img src={urls[file.thumb] || urls[file.path]} alt={file.name} loading="lazy" decoding="async" />
                ) : (
                  <div className="at-photo-empty"><ImageIcon /></div>
                )}
                <span className="at-photo-zoom" aria-hidden="true"><ZoomIn /></span>
              </button>
              {pending === file.path ? (
                <div className="at-photo-confirm">
                  <button type="button" className="yes" onClick={() => remove(file)}>Remove</button>
                  <button type="button" onClick={() => setPending(null)}>Keep</button>
                </div>
              ) : (
                <button type="button" className="at-photo-remove" onClick={() => setPending(file.path)} aria-label={`Remove ${file.name}`}>
                  <Trash2 />
                </button>
              )}
            </div>
          ))}
          <button type="button" className="at-photo-add" onClick={pick} disabled={busy} aria-label="Add more photos">
            {busy ? <Loader2 className="at-spin" /> : <Plus />}
          </button>
        </div>
      ) : (
        <div className="at-files">
          {files.map((file) => (
            <div key={file.path} className="at-file">
              <span className="at-file-icon">{file.type === "application/pdf" ? <FileText /> : <ImageIcon />}</span>
              <div className="at-file-body">
                <a className="at-file-name" href={urls[file.path] || undefined} target="_blank" rel="noreferrer">
                  {file.name}
                </a>
                <div className="at-file-meta">{formatFileSize(file.size)}</div>
              </div>
              {pending === file.path ? (
                <div className="at-file-confirm">
                  <button type="button" className="yes" onClick={() => remove(file)}>Remove</button>
                  <button type="button" onClick={() => setPending(null)}>Keep</button>
                </div>
              ) : (
                <>
                  <button type="button" className="at-file-view" onClick={() => setPreview(file)} aria-label={`View ${file.name}`} title="View">
                    <Eye />
                  </button>
                  <button type="button" className="at-file-remove" onClick={() => setPending(file.path)} aria-label={`Remove ${file.name}`} title="Remove">
                    <Trash2 />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <FilePreview
        file={preview}
        url={preview ? urls[preview.path] : undefined}
        onClose={() => setPreview(null)}
      />
    </GlassCard>
  );
}
