// Gods Plan Supplement is a sub-brand of God's Plan Gym, so the store uses the gym's
// address, phone numbers, email and social accounts (from the gym website, D:\gym\lib\content\brand.ts).
// Change them here and the footer, contact page and social links all follow.

export const parentBrand = {
  name: "God's Plan Gym",
  city: "Shivamogga",
} as const;

export const contact = {
  email: "Godsplangym01@gmail.com",
  phones: [
    { label: "+91 76766 66698", tel: "+917676666698" },
    { label: "+91 87621 55135", tel: "+918762155135" },
  ],
  addressLines: [
    "4th Floor, Shivmurthy Circle, above Reliance Trends,",
    "Yalburgi Colony, Jayanagar, Shivamogga, Karnataka,",
    "India, 577201",
  ],
} as const;

export const socials = [
  {
    kind: "instagram",
    label: "Instagram",
    handle: "@godsplangym01",
    href: "https://www.instagram.com/godsplangym01/",
  },
] as const;
