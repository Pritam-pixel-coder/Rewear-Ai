"use client";
import { useState } from "react";
import type { Piece } from "../lib/catalog";
import { ask } from "../lib/library";
import { Button } from "./ui/button";
export const categories = [
  "Tops",
  "Bottoms",
  "Outerwear",
  "Shoes",
  "Accessories",
];
export function attributes(data: FormData) {
  return {
    name: String(data.get("name")).trim(),
    category: String(data.get("category")),
    pattern: String(data.get("pattern")),
    style: String(data.get("style")),
    season: String(data.get("season")),
    color: String(data.get("color")),
    price: data.get("price") ? Number(data.get("price")) : undefined,
  };
}
export function Fields({
  item,
  cloud = false,
}: {
  item?: Piece;
  cloud?: boolean;
}) {
  const [message, set] = useState("");
  return (
    <>
      {!item && cloud && (
        <>
          <Button
            type="button"
            onClick={async (e) => {
              const form = e.currentTarget.form!;
              const photo = new FormData(form).get("photo") as File;
              if (!photo?.size || photo.size > 4000000)
                return set("Select a garment photo under 4 MB first.");
              set("Analyzing…");
              try {
                let image: string;
                try {
                  const bitmap = await createImageBitmap(photo, {
                    imageOrientation: "from-image",
                  });
                  const scale = Math.min(
                    1,
                    1024 / Math.max(bitmap.width, bitmap.height),
                  );
                  const canvas = document.createElement("canvas");
                  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
                  canvas.height = Math.max(
                    1,
                    Math.round(bitmap.height * scale),
                  );
                  const ctx = canvas.getContext("2d");
                  if (!ctx) throw Error();
                  ctx.fillStyle = "#fff";
                  ctx.fillRect(0, 0, canvas.width, canvas.height);
                  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
                  bitmap.close();
                  image = canvas.toDataURL("image/jpeg", 0.85);
                } catch {
                  if (photo.size > 2900000) throw Error();
                  const reader = new FileReader();
                  image = await new Promise<string>((ok, fail) => {
                    reader.onload = () => ok(String(reader.result));
                    reader.onerror = fail;
                    reader.readAsDataURL(photo);
                  });
                }
                const tags = await ask({ image });
                if (!tags) throw Error();
                for (const key of [
                  "name",
                  "category",
                  "color",
                  "style",
                  "pattern",
                ]) {
                  const field = form.elements.namedItem(
                    key,
                  ) as HTMLInputElement;
                  field.value = tags[key] ?? "";
                }
                set("Gemini suggestions applied. Review before saving.");
              } catch {
                set("Gemini unavailable. Enter details below.");
              }
            }}
          >
            Send photo to Gemini for tags
          </Button>
          <p role="status">{message}</p>
        </>
      )}
      <label>
        Item name
        <input
          name="name"
          required
          pattern=".*\S.*"
          defaultValue={item?.name}
          maxLength={60}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Category
          <select name="category" defaultValue={item?.category}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Season
          <select name="season" defaultValue={item?.season}>
            {["All year", "Spring", "Summer", "Autumn", "Winter"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {(["color", "style", "pattern"] as const).map((k) => (
          <label key={k} className="capitalize">
            {k}
            <input name={k} defaultValue={item?.[k]} maxLength={40} />
          </label>
        ))}
        <label>
          Price ($)
          <input
            name="price"
            type="number"
            min="0"
            max="1000000"
            step=".01"
            defaultValue={item?.price}
          />
        </label>
      </div>
    </>
  );
}
