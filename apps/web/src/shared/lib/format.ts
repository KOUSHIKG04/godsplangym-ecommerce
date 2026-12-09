export const inr = (n: number | string | null | undefined): string =>
  "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");

export const pctOff = (price: number, mrp: number): number =>
  mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

export function deliveryWindow(days: [number, number] = [3, 5]): string {
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  const a = new Date();
  a.setDate(a.getDate() + days[0]);
  const b = new Date();
  b.setDate(b.getDate() + days[1]);
  return `${fmt(a)} – ${fmt(b)}`;
}
