"use client";
import { useState } from "react";
import { dominant } from "../lib/color";
export default function Photo() {
  const [hint, say] = useState("");
  return (
    <label>
      Garment photo
      <input
        type="file"
        required
        name="photo"
        accept="image/jpeg,image/png,image/webp"
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          say("");
          if (!file || file.size > 4000000) return;
          try {
            const bitmap = await createImageBitmap(file);
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 40;
            const ctx = canvas.getContext("2d")!;
            ctx.drawImage(bitmap, 0, 0, 40, 40);
            bitmap.close();
            const color = dominant(ctx.getImageData(12, 10, 16, 20).data);
            if (!color || input.files?.[0] !== file || !input.form) return;
            const field = input.form.elements.namedItem(
              "color",
            ) as HTMLInputElement;
            if (!field.value || field.value === field.dataset.estimate) {
              field.value = color;
              field.dataset.estimate = color;
              say(
                "Estimated center color from photo · " +
                  color +
                  ". You can edit it below.",
              );
            }
          } catch {
            say("Unable to estimate color. Check your image.");
          }
        }}
      />
      <small role="status">{hint}</small>
    </label>
  );
}
