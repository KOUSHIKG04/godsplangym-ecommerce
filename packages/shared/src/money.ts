// The store prices everything in whole rupees (GST included). Razorpay wants paise, so the only
// conversion is toPaise, used when a payment is created.

export const inr = (n: number | string | null | undefined): string =>
  "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");

export const toPaise = (rupees: number): number => Math.round(rupees * 100);

export const pctOff = (price: number, mrp: number): number =>
  mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
