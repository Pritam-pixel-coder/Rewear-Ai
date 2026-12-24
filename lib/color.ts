const palette: Record<string, number[]> = {
  Black: [25, 25, 26],
  White: [246, 246, 246],
  Cream: [231, 222, 201],
  Grey: [132, 132, 132],
  Brown: [115, 75, 51],
  Tan: [190, 151, 117],
  Navy: [34, 43, 73],
  Blue: [61, 113, 176],
  Green: [54, 105, 66],
  Sage: [154, 171, 139],
  Lilac: [181, 153, 199],
  Purple: [106, 62, 123],
  Pink: [220, 139, 164],
  Red: [191, 44, 48],
  Orange: [222, 122, 61],
  Yellow: [230, 200, 66],
};
export function dominant(pixels: Uint8ClampedArray) {
  const counts = new Map<string, number>();
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    let min = Infinity,
      name = "";
    for (const [color, ref] of Object.entries(palette)) {
      const d = ref.reduce(
        (total, v, k) => total + (pixels[i + k] - v) ** 2,
        0,
      );
      if (d < min) {
        min = d;
        name = color;
      }
    }
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}
