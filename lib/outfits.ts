import type { Piece } from "./catalog";
const norm = (s?: string) => s?.trim().toLowerCase() || "";
const neutral = (p: Piece) =>
  /^(cream|brown|beige|black|white|grey|gray|navy|tan|ivory)$/.test(
    norm(p.color),
  );
function compatible(a: Piece, b: Piece) {
  return (
    a.category !== b.category &&
    (!a.color ||
      !b.color ||
      neutral(a) ||
      neutral(b) ||
      norm(a.color) === norm(b.color) ||
      (norm(a.style) !== "" && norm(a.style) === norm(b.style))) &&
    (!a.season ||
      !b.season ||
      a.season === "All year" ||
      b.season === "All year" ||
      a.season === b.season)
  );
}
export function suggest(
  items: Piece[],
  prompt: string,
  anchor?: Piece,
  offset = 0,
) {
  const cold = /rain|winter|cold|cool|chilly/i.test(prompt);
  const smart = /work|office|smart|formal|dinner|meeting|wedding/i.test(prompt);
  const season = cold
    ? "Winter"
    : /summer|hot|warm/i.test(prompt)
      ? "Summer"
      : "All year";
  const score = (p: Piece) =>
    Number(norm(p.style) === (smart ? "smart" : "casual")) * 3 +
    Number(p.season === season) * 2 -
    Number(
      season !== "All year" &&
        !!p.season &&
        p.season !== season &&
        p.season !== "All year",
    ) *
      5 +
    [p.color, p.style, p.pattern, p.name].filter(
      (v) => v && norm(prompt).includes(norm(v)),
    ).length *
      4;
  const selected: Piece[] = anchor ? [anchor] : [];
  for (const cat of [
    "Tops",
    "Bottoms",
    "Shoes",
    ...(cold ? ["Outerwear"] : []),
    "Accessories",
  ]) {
    if (selected.some((x) => x.category === cat)) continue;
    const options = items
      .filter(
        (p) =>
          p.category === cat &&
          p.id !== anchor?.id &&
          selected.every((x) => compatible(p, x)),
      )
      .sort((a, b) => score(b) - score(a));
    if (options.length) selected.push(options[offset % options.length]);
  }
  const neutralPiece = selected.find(neutral);
  return {
    ids: selected.map((p) => p.id),
    reason: [
      neutralPiece
        ? neutralPiece.name + " gives the look a neutral base."
        : "These pieces fill different roles in the outfit.",
      cold && selected.some((p) => p.category === "Outerwear")
        ? "An outer layer adds warmth."
        : "",
      smart && selected.some((p) => norm(p.style) === "smart")
        ? "The tailored accent suits a smarter occasion."
        : "",
      "Everything comes from your current rotation. Extra cost $0.",
    ].join(" "),
  };
}
export function evaluate(candidate: Piece, items: Piece[]) {
  const other = items.filter((p) => p.category !== candidate.category);
  const matches = other.filter((p) => compatible(candidate, p));
  const similar = items.filter(
    (p) =>
      p.category === candidate.category &&
      ((!!candidate.color && norm(candidate.color) === norm(p.color)) ||
        norm(p.name) === norm(candidate.name) ||
        (!!candidate.pattern &&
          !!candidate.style &&
          norm(p.style) === norm(candidate.style) &&
          norm(p.pattern) === norm(candidate.pattern))),
  );
  const combos: Piece[][] = [];
  pairs: for (const a of matches)
    for (const b of matches) {
      if (a.id >= b.id || !compatible(a, b)) continue;
      const set = [candidate, a, b];
      if (!["Tops", "Bottoms"].every((c) => set.some((p) => p.category === c)))
        continue;
      combos.push(set);
      if (combos.length >= 6) break pairs;
    }
  const parts = [
    {
      label: "Compatibility",
      max: 40,
      value: Math.round((40 * matches.length) / Math.max(1, other.length)),
      why:
        matches.length +
        " of " +
        other.length +
        " other-category items work by color, style and season.",
    },
    {
      label: "Versatility",
      max: 30,
      value: Math.min(30, combos.length * 5),
      why: "Five points per distinct three-piece outfit, up to six.",
    },
    {
      label: "Seasonal use",
      max: 15,
      value: candidate.season === "All year" ? 15 : 4,
      why: "Year-round use earns 15 points, one season earns 4.",
    },
    {
      label: "Uniqueness",
      max: 15,
      value: Math.max(0, 15 - 5 * similar.length),
      why: "Each similar item in the same category subtracts five points.",
    },
  ];
  return {
    score: parts.reduce((a, p) => a + p.value, 0),
    parts,
    similar,
    combos: combos.slice(0, 6),
  };
}
