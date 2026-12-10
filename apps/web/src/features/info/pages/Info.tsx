"use client";
import { useEffect } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import NotFound from "./NotFound.tsx";
import { contact, parentBrand } from "../../../shared/lib/contact.ts";

const PAGES: Record<string, { title: string; body: ReactNode }> = {
  about: {
    title: "ABOUT GODS PLAN",
    body: (
      <>
        <p>
          Gods Plan Supplement is the sports-nutrition store of {parentBrand.name},{" "}
          {parentBrand.city}, built on one promise: every tub is the real thing. We buy directly
          from brands and their authorised importers — never from grey-market traders — and store
          stock in climate-controlled warehouses.
        </p>
        <h2>What we stand for</h2>
        <ul>
          <li>100% authentic, brand-sealed products with verifiable batch codes</li>
          <li>Honest pricing, with MRP and discounts shown up front</li>
          <li>Fast dispatch within 24 hours, pan-India</li>
          <li>Real people on support, from the team at {parentBrand.name}</li>
        </ul>
      </>
    ),
  },
  shipping: {
    title: "SHIPPING POLICY",
    body: (
      <>
        <p>
          Orders are packed and dispatched within 24 hours (Monday–Saturday). Delivery usually takes
          2–5 working days depending on your PIN code.
        </p>
        <h2>Charges</h2>
        <p>
          A flat <b>₹79 delivery charge</b> applies to every order. All orders are paid online by
          UPI, card or net banking.
        </p>
        <h2>Tracking</h2>
        <p>
          Use{" "}
          <Link className="gold" href="/track">
            Track order
          </Link>{" "}
          with your order number and mobile number at any time.
        </p>
      </>
    ),
  },
  returns: {
    title: "CANCELLATION & REFUND POLICY",
    body: (
      <>
        <p>
          If your product arrives damaged, tampered with, expired or incorrect, tell us within{" "}
          <b>7 days</b> of delivery and we’ll replace it or refund you in full.
        </p>
        <h2>Conditions</h2>
        <ul>
          <li>The seal must be unbroken (unless the product was damaged or incorrect).</li>
          <li>Keep the original packaging and invoice.</li>
        </ul>
        <h2>Cancellations</h2>
        <p>
          You can cancel an order from its order page until it is packed. Prepaid orders are
          refunded to the original payment method within 5–7 working days.
        </p>
      </>
    ),
  },
  authenticity: {
    title: "VERIFY AUTHENTICITY",
    body: (
      <>
        <p>
          Every product we sell comes directly from the brand or its authorised importer. Each pack
          carries the brand’s seal and a batch / lot code.
        </p>
        <h2>How to verify</h2>
        <ol>
          <li>Find the batch code or scratch code on the pack.</li>
          <li>
            Enter it on the brand’s official verification page (GNC, C9 Nutrition and Outlast Labz
            all offer one).
          </li>
          <li>
            If anything doesn’t match,{" "}
            <Link className="gold" href="/info/contact">
              contact us
            </Link>{" "}
            — we’ll refund you in full.
          </li>
        </ol>
      </>
    ),
  },
  faq: {
    title: "FAQS",
    body: (
      <>
        {[
          [
            "Are your products original?",
            "Yes. We source only from brands and authorised importers, and every pack has a verifiable batch code.",
          ],
          [
            "Do you offer cash on delivery?",
            "No. All orders are paid online by UPI, card or net banking.",
          ],
          [
            "How long does delivery take?",
            "Usually 2–5 working days after dispatch. We dispatch within 24 hours.",
          ],
          [
            "Which coupon codes can I use?",
            "GODSPLAN10 gives 10% off (up to ₹500). FIRSTGAIN gives ₹200 off orders above ₹1,999. One coupon per order.",
          ],
          ["Can I cancel my order?", "Yes — from your order page, until the order is packed."],
          [
            "Do I need an account?",
            "No, you can check out as a guest. An account lets you see order history and save addresses and your wishlist.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </>
    ),
  },
  contact: {
    title: "CONTACT US",
    body: (
      <>
        <p>
          Email{" "}
          <a className="gold" href={`mailto:${contact.email}`}>
            {contact.email}
          </a>{" "}
          or call{" "}
          {contact.phones.map((p, i) => (
            <span key={p.tel}>
              {i > 0 && " or "}
              <a className="gold" href={`tel:${p.tel}`}>
                {p.label}
              </a>
            </span>
          ))}
          .
        </p>
        <h2>Visit us</h2>
        <p>
          {parentBrand.name}
          <br />
          {contact.addressLines.join(" ")}
        </p>
      </>
    ),
  },
  terms: {
    title: "TERMS & CONDITIONS",
    body: (
      <>
        <p>
          By using this website and placing an order you agree to these terms. Prices are in Indian
          Rupees and include GST. We may cancel an order if an item becomes unavailable or a pricing
          error occurs; any payment is refunded in full.
        </p>
        <p>
          Supplements are not a substitute for a balanced diet. Consult a doctor before use if you
          are pregnant, nursing, under 18 or have a medical condition.
        </p>
      </>
    ),
  },
  disclaimer: {
    title: "DISCLAIMER",
    body: (
      <>
        <p>
          Products sold on this website are food supplements. They are not medicines and are not
          intended to diagnose, treat, cure or prevent any disease.
        </p>
        <h2>Before you use a supplement</h2>
        <ul>
          <li>Read the label and follow the serving size printed on the pack.</li>
          <li>
            Consult a doctor first if you are pregnant, nursing, under 18, on medication or have a
            medical condition.
          </li>
          <li>Supplements are not a substitute for a varied, balanced diet.</li>
        </ul>
        <h2>Product information</h2>
        <p>
          Nutrition values, images and descriptions come from the brands. Packaging can change
          between batches; the label on the product you receive is the final reference. Results vary
          from person to person and depend on training, diet and rest.
        </p>
      </>
    ),
  },
  grievance: {
    title: "GRIEVANCE REDRESSAL",
    body: (
      <>
        <p>
          If you have a complaint about an order, a product or this website, please contact our
          Grievance Officer, as required under the Consumer Protection (E-Commerce) Rules, 2020.
        </p>
        <h2>Grievance Officer</h2>
        <p>
          {parentBrand.name}, {parentBrand.city}
          <br />
          Email:{" "}
          <a className="gold" href={`mailto:${contact.email}`}>
            {contact.email}
          </a>
          <br />
          Phone:{" "}
          {contact.phones.map((p, i) => (
            <span key={p.tel}>
              {i > 0 && " / "}
              <a className="gold" href={`tel:${p.tel}`}>
                {p.label}
              </a>
            </span>
          ))}
          <br />
          {contact.addressLines.join(" ")}
        </p>
        <h2>How we handle complaints</h2>
        <ul>
          <li>Include your order number and a short description of the issue.</li>
          <li>We acknowledge every complaint within 48 hours.</li>
          <li>We aim to resolve it within one month of receiving it.</li>
        </ul>
      </>
    ),
  },
  privacy: {
    title: "PRIVACY POLICY",
    body: (
      <>
        <p>
          We collect only what we need to deliver your order: your name, contact details and
          address. We never sell your data. Payment details are handled by the payment gateway and
          are never stored on our servers.
        </p>
        <p>If you subscribe to our newsletter you can unsubscribe at any time from any email.</p>
      </>
    ),
  },
};

export default function Info() {
  const { page } = useParams<{ page: string }>();
  const content = page ? PAGES[page] : undefined;
  useEffect(() => {
    if (content) document.title = `${content.title} — Gods Plan Supplement`;
  }, [content]);
  if (!content) return <NotFound />;
  return (
    <>
      <div className="page-head">
        <div className="container">
          <h1>{content.title}</h1>
        </div>
      </div>
      <div className="container prose" style={{ padding: "24px var(--gutter) 72px" }}>
        {content.body}
      </div>
    </>
  );
}
