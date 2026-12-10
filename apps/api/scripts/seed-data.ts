import type { Category, Coupon, Product, Review } from "@gods-plan/shared";

// Starter catalogue: loaded by `bun run db:import` into an empty database, and by the demo and tests.
// Prices are in whole rupees (INR), inclusive of GST.

export const categories: Category[] = [
  { id: "protein", name: "Proteins", tagline: "Whey · Isolate · Casein" },
  { id: "gainers", name: "Mass Gainers", tagline: "Bulk · Strength · Size" },
  { id: "pre-workout", name: "Energy & Pre-Workout", tagline: "Focus · Pump" },
  { id: "recovery", name: "Repair & Recovery", tagline: "BCAA · Glutamine" },
  { id: "vitamins", name: "Vitamins", tagline: "Daily essentials" },
];

export const products: Product[] = [
  {
    id: "p-gnc-pro-gainer",
    slug: "gnc-pro-performance-weight-gainer",
    name: "GNC Pro Performance Weight Gainer",
    brand: "GNC",
    category: "gainers",
    image: "/images/gnc-weight-gainer.webp",
    thumb: "/images/gnc-weight-gainer-sm.webp",
    heroColor: "#B3121C",
    headline: ["WEIGHT", "GAINER", "PRO"],
    flavor: "Double Chocolate",
    tags: ["bestseller"],
    badge: "BESTSELLER",
    description:
      "A high-calorie, low-fat weight gain formula built on whey protein concentrate with added vitamins, minerals and digestive enzymes. Each serving delivers 58 g protein, 2,558 kcal and 475 g carbs to help hard gainers put on quality size.",
    highlights: [
      ["58G", "Protein"],
      ["2558", "Calories"],
      ["475G", "Carbs"],
    ],
    nutrition: [
      ["Serving size", "4 scoops (approx. 650 g per day)"],
      ["Protein", "58 g"],
      ["Energy", "2,558 kcal"],
      ["Carbohydrates", "475 g"],
      ["Added", "Vitamins, minerals & digestive enzymes"],
    ],
    howToUse:
      "Mix 2 scoops in 400 ml of milk or water. Take twice a day — post-workout and between meals.",
    variants: [
      { id: "gnc-1kg", label: "1 kg", price: 1799, mrp: 2099, stock: 40 },
      { id: "gnc-3kg", label: "3 kg", price: 4299, mrp: 5199, stock: 25 },
    ],
  },
  {
    id: "p-c9-mass-gainer",
    slug: "c9-muscle-mass-gainer",
    name: "C9 Nutrition Muscle Mass Gainer",
    brand: "C9 Nutrition",
    category: "gainers",
    image: "/images/c9-mass-gainer.webp",
    thumb: "/images/c9-mass-gainer-sm.webp",
    heroColor: "#D9342B",
    headline: ["MUSCLE", "MASS", "GAINER"],
    flavor: "Delicious Chocolate",
    tags: ["bestseller", "new"],
    badge: "NEW DROP",
    description:
      "A clean mass gainer fortified with 3 g creatine, 1,200 mg L-glutamine and 730 mg BCAA per serving plus added digestive enzymes, so you can bulk without the bloat. 100% vegetarian.",
    highlights: [
      ["3G", "Creatine"],
      ["1200MG", "L-Glutamine"],
      ["730MG", "BCAA"],
    ],
    nutrition: [
      ["Serving size", "100 g"],
      ["Protein", "62.5 g (per 2 servings)"],
      ["Carbohydrates", "150 g (per 2 servings)"],
      ["Creatine", "3 g"],
      ["L-Glutamine", "1,200 mg"],
      ["BCAA", "730 mg"],
      ["Vitamins", "11 added vitamins"],
    ],
    howToUse: "Mix 1 serving (100 g) in 300–400 ml of milk. Take 1–2 servings daily.",
    variants: [
      { id: "c9-500g", label: "500 g", price: 749, mrp: 999, stock: 60 },
      { id: "c9-1kg", label: "1 kg", price: 1899, mrp: 2499, stock: 45 },
      { id: "c9-3kg", label: "3 kg", price: 3499, mrp: 4599, stock: 18 },
    ],
  },
  {
    id: "p-outlast-iso",
    slug: "outlast-labz-iso-natural-whey",
    name: "Outlast Labz Iso-Natural Whey",
    brand: "Outlast Labz",
    category: "protein",
    image: "/images/outlast-iso-natural.webp",
    thumb: "/images/outlast-iso-natural-sm.webp",
    heroColor: "#8A8A88",
    headline: ["ISO", "NATURAL", "WHEY"],
    flavor: "Gourmet Chocolate",
    tags: ["bestseller", "featured"],
    badge: "100% ISOLATE",
    description:
      "Naturally flavoured whey isolate with 25 g protein, 5.5 g BCAA and 5 g glutamine per scoop. Stimulates muscle growth, enhances recovery and supports immunity — light on the stomach, easy to mix.",
    highlights: [
      ["25G", "Protein"],
      ["5.5G", "BCAA"],
      ["5G", "Glutamine"],
    ],
    nutrition: [
      ["Serving size", "1 scoop (32 g)"],
      ["Protein", "25 g"],
      ["BCAA", "5.5 g"],
      ["Glutamine", "5 g"],
      ["Servings", "70 (5 lbs)"],
    ],
    howToUse:
      "Mix 1 scoop in 200–250 ml of cold water or milk. Take within 30 minutes after training.",
    variants: [
      { id: "out-2lb", label: "2 lbs", price: 2999, mrp: 3499, stock: 30 },
      { id: "out-5lb", label: "5 lbs", price: 5999, mrp: 6999, stock: 20 },
    ],
  },
];

export const reviews: Omit<Review, "id" | "verified" | "createdAt">[] = [
  {
    productId: "p-gnc-pro-gainer",
    name: "Arjun K.",
    city: "Bengaluru",
    rating: 5,
    text: "Put on 6 kg in 10 weeks with the GNC Pro gainer. Sealed, genuine and delivered in two days.",
  },
  {
    productId: "p-gnc-pro-gainer",
    name: "Vikram S.",
    city: "Pune",
    rating: 4,
    text: "Great taste with milk. Heavy shake, so I split it into two servings.",
  },
  {
    productId: "p-c9-mass-gainer",
    name: "Sneha R.",
    city: "Mumbai",
    rating: 5,
    text: "Best price I found for C9. The chocolate flavour mixes clean — no clumps. Will reorder.",
  },
  {
    productId: "p-c9-mass-gainer",
    name: "Imran A.",
    city: "Lucknow",
    rating: 4,
    text: "Good gainer for the price, and the added creatine is a bonus.",
  },
  {
    productId: "p-outlast-iso",
    name: "Rahul M.",
    city: "Hyderabad",
    rating: 5,
    text: "Iso-Natural sits light and the batch code verified on the brand site. Gods Plan is my go-to now.",
  },
  {
    productId: "p-outlast-iso",
    name: "Neha P.",
    city: "Delhi",
    rating: 5,
    text: "Very clean isolate, no bloating at all. Gourmet chocolate is genuinely tasty.",
  },
];

export const coupons: Coupon[] = [
  {
    code: "GODSPLAN10",
    type: "percent",
    value: 10,
    maxDiscount: 500,
    minSubtotal: 0,
    description: "10% off (up to ₹500)",
  },
  {
    code: "FIRSTGAIN",
    type: "flat",
    value: 200,
    maxDiscount: 200,
    minSubtotal: 1999,
    description: "₹200 off orders above ₹1,999",
  },
];
