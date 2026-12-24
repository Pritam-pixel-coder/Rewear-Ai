export type Piece = {
  color?: string;
  style?: string;
  pattern?: string;
  price?: number;
  season?: string;
  id: string;
  name: string;
  category: string;
  src: string;
};
export const samples: Piece[] = [
  [56, "Wool Overcoat", "Outerwear"],
  [61, "Striped Knit", "Tops"],
  [248, "Penny Loafers", "Shoes"],
  [52, "Cotton Sweatshirt", "Tops"],
  [41, "Black Joggers", "Bottoms"],
  [57, "Sleeveless Top", "Tops"],
  [239, "Slingback Flats", "Shoes"],
  [63, "Navy Overcoat", "Outerwear"],
  [59, "Crewneck Knit", "Tops"],
  [58, "Lilac Sweater", "Tops"],
].map(([id, name, category]) => ({
  id: String(id),
  color:
    (
      {
        56: "Brown",
        61: "White",
        52: "Cream",
        239: "Brown",
        63: "Navy",
        59: "Navy",
        58: "Lilac",
      } as Record<string, string>
    )[id] ?? "Black",
  pattern: id === 61 ? "Striped" : "Solid",
  style: [56, 248, 63, 239].includes(Number(id)) ? "Smart" : "Casual",
  season:
    category === "Outerwear" ? "Winter" : id === 57 ? "Summer" : "All year",
  name: String(name),
  category: String(category),
  src: "/" + id + ".jpg",
}));
