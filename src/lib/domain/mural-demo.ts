import type { CellRect } from "@/lib/domain/geometry";

export type DemoAdvertisement = CellRect & {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  initials: string;
  fill: string;
  accent: string;
  destinationUrl: string;
};

/**
 * Temporary public fixtures keep the mural useful before D1 is connected.
 * They are deliberately kept in one module so replacing them with a query is
 * a data-layer change, not a UI rewrite.
 */
export const DEMO_ADVERTISEMENTS: DemoAdvertisement[] = [
  {
    id: "orbit",
    slug: "orbit",
    name: "Orbit",
    category: "Finanças",
    description: "Seu dinheiro, em movimento.",
    initials: "OR",
    fill: "#d9e5ff",
    accent: "#2c78fc",
    destinationUrl: "https://example.com/orbit",
    x: 2,
    y: 3,
    width: 12,
    height: 10,
  },
  {
    id: "forge",
    slug: "forge",
    name: "Forge",
    category: "Dev tools",
    description: "Ship something people love.",
    initials: "FG",
    fill: "#e5ddff",
    accent: "#7667e8",
    destinationUrl: "https://example.com/forge",
    x: 17,
    y: 6,
    width: 10,
    height: 8,
  },
  {
    id: "pixel",
    slug: "pixel",
    name: "Pixel",
    category: "Design",
    description: "Make the internet feel human.",
    initials: "PX",
    fill: "#fff0d2",
    accent: "#d68100",
    destinationUrl: "https://example.com/pixel",
    x: 30,
    y: 4,
    width: 7,
    height: 7,
  },
  {
    id: "loop",
    slug: "loop",
    name: "Loop",
    category: "Community",
    description: "A calmer way to collaborate.",
    initials: "LP",
    fill: "#d8f5e0",
    accent: "#299c54",
    destinationUrl: "https://example.com/loop",
    x: 42,
    y: 8,
    width: 14,
    height: 10,
  },
  {
    id: "atlas",
    slug: "atlas",
    name: "Atlas",
    category: "Travel",
    description: "Find your next beautiful place.",
    initials: "AT",
    fill: "#d7f2f2",
    accent: "#15888b",
    destinationUrl: "https://example.com/atlas",
    x: 61,
    y: 3,
    width: 9,
    height: 11,
  },
  {
    id: "nova",
    slug: "nova",
    name: "Nova",
    category: "AI",
    description: "A little more signal, every day.",
    initials: "NV",
    fill: "#ffe0ec",
    accent: "#d6409f",
    destinationUrl: "https://example.com/nova",
    x: 74,
    y: 18,
    width: 18,
    height: 9,
  },
  {
    id: "lumen",
    slug: "lumen",
    name: "Lumen",
    category: "Wellbeing",
    description: "Make room for what matters.",
    initials: "LM",
    fill: "#f0e5ff",
    accent: "#9a5dd8",
    destinationUrl: "https://example.com/lumen",
    x: 4,
    y: 21,
    width: 15,
    height: 11,
  },
  {
    id: "north",
    slug: "north",
    name: "North",
    category: "Product",
    description: "Know what to build next.",
    initials: "NO",
    fill: "#e3edff",
    accent: "#4769bc",
    destinationUrl: "https://example.com/north",
    x: 22,
    y: 20,
    width: 12,
    height: 13,
  },
  {
    id: "weave",
    slug: "weave",
    name: "Weave",
    category: "Remote work",
    description: "Work that fits together.",
    initials: "WV",
    fill: "#ffe8d7",
    accent: "#c35c20",
    destinationUrl: "https://example.com/weave",
    x: 38,
    y: 22,
    width: 20,
    height: 12,
  },
  {
    id: "clear",
    slug: "clear",
    name: "Clear",
    category: "Security",
    description: "Privacy without the footnotes.",
    initials: "CL",
    fill: "#def6e4",
    accent: "#238445",
    destinationUrl: "https://example.com/clear",
    x: 61,
    y: 27,
    width: 11,
    height: 10,
  },
  {
    id: "rune",
    slug: "rune",
    name: "Rune",
    category: "Writing",
    description: "Turn rough thoughts into clear words.",
    initials: "RN",
    fill: "#e6e1ff",
    accent: "#6150c4",
    destinationUrl: "https://example.com/rune",
    x: 75,
    y: 31,
    width: 16,
    height: 13,
  },
];

export function occupiedDemoCells(): number {
  return DEMO_ADVERTISEMENTS.reduce((total, ad) => total + ad.width * ad.height, 0);
}

export function findDemoAdvertisement(identifier: string): DemoAdvertisement | undefined {
  return DEMO_ADVERTISEMENTS.find(
    (ad) => ad.id === identifier || ad.slug === identifier,
  );
}
