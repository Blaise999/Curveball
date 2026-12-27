"use client";

import { useRef, useState } from "react";

export function ImagePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (uri: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/pin", { method: "POST", body });
      const data = (await res.json()) as { uri?: string; error?: string };
      if (!res.ok || !data.uri) {
        setError(data.error ?? "Upload failed.");
        return;
      }
      onChange(data.uri);
    } catch {
      setError("Upload failed. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <span className="label">Image</span>
      <div
        className="drop"
        data-busy={busy}
        role="button"
        tabIndex={0}
        onClick={() => !busy && input.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !busy) input.current?.click();
        }}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="drop-preview" src={value} alt="" />
        ) : (
          <div className="drop-preview" />
        )}
        <span className="small mute">
          {busy
            ? "Pinning to IPFS…"
            : value
              ? "Pinned. Tap to replace."
              : "Tap to pick a picture. PNG, JPEG, GIF or WebP, under 3MB."}
        </span>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
        }}
      />
      {error && <p className="err" style={{ marginTop: 8 }}>{error}</p>}
    </div>
  );
}
