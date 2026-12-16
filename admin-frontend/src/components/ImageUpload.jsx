import { useRef, useState } from "react";
import { uploadImage } from "../lib/api.js";

// Image picker that uploads the chosen file to /api/uploads and reports the
// hosted URL back through onChange. Also allows pasting an external URL.
export function ImageUpload({ label = "Image", value, onChange }) {
  const fileInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const url = await uploadImage(file);
      if (url) onChange({ target: { value: url } });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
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
