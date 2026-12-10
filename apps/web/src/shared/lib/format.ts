export { inr, pctOff } from "@gods-plan/shared";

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
