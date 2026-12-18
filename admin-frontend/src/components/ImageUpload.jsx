import { useEffect, useRef, useState } from "react";
import { api, uploadImage } from "../lib/api.js";

// Best-effort removal of a freshly uploaded image that was never attached to a
// saved record (form abandoned, replaced, or the save was rejected).
const discardUpload = (url) => {
  if (url) api("/api/uploads", { method: "DELETE", body: { url } }).catch(() => undefined);
};

// Image picker that uploads the chosen file to /api/uploads and reports the
// hosted URL back through onChange. Also allows pasting an external URL.
// `resetKey` identifies the form the control belongs to: when it changes
// (switching to edit another record, cancelling, or a successful reset) any
// in-flight upload is invalidated so a late result cannot land in the new form.
// `onBusyChange` lets the parent block submission while an upload is pending.
export function ImageUpload({ label = "Image", value, onChange, resetKey, onBusyChange }) {
  const fileInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  // Tracks the object this control uploaded that is not yet committed to a
  // saved record, so it can be removed if the form is discarded.
  const pendingUploadedUrl = useRef(null);

  useEffect(() => {
    // A new form identity invalidates any pending upload and clears stale
    // error text; the returned URL from the old upload is discarded.
    generation.current += 1;
    setBusy(false);
    setError("");
    onBusyChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  useEffect(() => () => discardUpload(pendingUploadedUrl.current), []);

  const setBusyState = (next) => {
    setBusy(next);
    onBusyChange?.(next);
  };

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const requestGeneration = ++generation.current;
    setBusyState(true);
    setError("");
    try {
      const url = await uploadImage(file);
      // Discard the result if the form changed while the upload was in flight.
      if (requestGeneration !== generation.current) {
        discardUpload(url);
        return;
      }
      if (url) {
        // Replacing an earlier uncommitted upload: remove it so it is not left
        // public without a catalog reference.
        if (pendingUploadedUrl.current && pendingUploadedUrl.current !== url) {
          discardUpload(pendingUploadedUrl.current);
        }
        pendingUploadedUrl.current = url;
        onChange({ target: { value: url } });
      }
    } catch (err) {
      if (requestGeneration !== generation.current) return;
      setError(err.message);
    } finally {
      if (requestGeneration === generation.current) setBusyState(false);
    }
  };

  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={value ?? ""}
        placeholder="Upload a file or paste an image URL"
        onChange={onChange}
      />
      <span className="muted state-note">
        {busy
          ? "Uploading…"
          : value
            ? "Image is set."
            : "No image yet."}
      </span>
      {error && <span className="error-note">{error}</span>}
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml"
        style={{ display: "none" }}
        onChange={pick}
      />
      <button
        type="button"
        className="button secondary"
        disabled={busy}
        onClick={() => fileInput.current?.click()}
      >
        {busy ? "Uploading…" : "Upload image"}
      </button>
    </label>
  );
}
