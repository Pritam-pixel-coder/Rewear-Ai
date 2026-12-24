import {
  LayoutGrid,
  Shirt,
  Sparkles,
  ScanLine,
  ShoppingBag,
  RefreshCw,
  CalendarDays,
  ChartNoAxesCombined,
  Settings,
  UserRound,
} from "lucide-react";
export const routes = [
  { slug: "dashboard", name: "Dashboard", icon: LayoutGrid, description: "" },
  { slug: "wardrobe", name: "My Wardrobe", icon: Shirt, description: "" },
  {
    slug: "stylist",
    name: "AI Stylist",
    icon: Sparkles,
    description:
      "Plan outfits around your day, weather and personal style with Gemini.",
  },
  {
    slug: "studio",
    name: "Virtual Studio",
    icon: ScanLine,
    description:
      "Compare Clothsy previews with your original photo. Requires adult confirmation and consent. Previews cannot guarantee fit.",
  },
  {
    slug: "shopping",
    name: "Purchase Advisor",
    icon: ShoppingBag,
    description:
      "Check how a potential purchase works with pieces you already own.",
  },
  {
    slug: "revival",
    name: "Wardrobe Revival",
    icon: RefreshCw,
    description:
      "Rediscover pieces you rarely wear through fresh outfit ideas.",
  },
  {
    slug: "calendar",
    name: "Outfit Calendar",
    icon: CalendarDays,
    description: "Plan looks and record what you wore.",
  },
  {
    slug: "analytics",
    name: "Analytics",
    icon: ChartNoAxesCombined,
    description:
      "Track cost per wear, wardrobe usage and purchases you chose to skip.",
  },
  {
    slug: "settings",
    name: "Settings",
    icon: Settings,
    description: "Manage personal preferences, photo consent and privacy.",
  },
  {
    slug: "login",
    name: "Sign in",
    icon: UserRound,
    description:
      "Private wardrobes and account access will be available with Supabase authentication.",
  },
];
