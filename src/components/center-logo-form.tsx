"use client";

import { useRef, useState } from "react";
import { removeCenterLogo, saveCenterLogo } from "@/server/actions/centers";
import { SubmitButton } from "./submit-button";

/** Largest side sent to the server. The server stores the logo at 256 px anyway. */
const SEND_MAX_SIDE = 256;
/** A photo larger than this is refused before the browser shrinks it. */
const PICK_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Shrink a photo in the browser before it is sent, so a large camera picture does not hit
 * the 1 MB Server Action body limit. SVG and anything the browser cannot draw go as they are.
 */
async function shrinkForUpload(file: File): Promise<File> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, SEND_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (!blob) return file;
    return new File([blob], "logo.png", { type: "image/png" });
  } catch {
    return file;
  }
}

export function CenterLogoForm({
  establishmentId,
  hasLogo,
  labels,
}: {
  establishmentId: string;
  hasLogo: boolean;
  labels: {
    title: string;
    hint: string;
    upload: string;
    replace: string;
    remove: string;
    empty: string;
    saving: string;
    tooBig?: string;
  };
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [notice, setNotice] = useState("");

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const picked = input.files?.[0];
    if (!picked) return;
    if (picked.size > PICK_MAX_BYTES) {
      input.value = "";
      setNotice(labels.tooBig ?? "");
      return;
    }
    setNotice("");
    const ready = await shrinkForUpload(picked);
    if (ready !== picked) {
      const transfer = new DataTransfer();
      transfer.items.add(ready);
      input.files = transfer.files;
    }
    formRef.current?.requestSubmit();
  }

  return (
    <section className="mt-6 grid gap-3">
      <h3>{labels.title}</h3>
      <p className="text-sm text-muted-foreground">{hasLogo ? labels.hint : labels.empty}</p>
      {notice ? <p className="text-sm text-destructive">{notice}</p> : null}
      <form ref={formRef} action={saveCenterLogo} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="establishment_id" value={establishmentId} />
        <label className="grid gap-1 text-sm">
          <span>{labels.title}</span>
          <input
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
            required
            className="text-sm"
            onChange={onPick}
          />
        </label>
        <SubmitButton label={hasLogo ? labels.replace : labels.upload} pendingLabel={labels.saving} />
      </form>
      {hasLogo ? (
        <form action={removeCenterLogo}>
          <input type="hidden" name="establishment_id" value={establishmentId} />
          <SubmitButton label={labels.remove} pendingLabel={labels.saving} variant="destructive" />
        </form>
      ) : null}
    </section>
  );
}
