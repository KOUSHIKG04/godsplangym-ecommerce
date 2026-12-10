"use client";
import Link from "next/link";
import Icon from "../shared/ui/Icon.tsx";
import { contact, parentBrand, socials } from "../shared/lib/contact.ts";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__top">
          <div className="footer__brand">
            <Link className="footer__logo" href="/" aria-label="Gods Plan Supplement home">
              <img src="/images/logo-icon.webp" alt="" width="40" height="40" />
              <span>
                GODS PLAN <b>SUPPLEMENT</b>
              </span>
            </Link>
            <p>
              Authentic sports nutrition from {parentBrand.name}, {parentBrand.city}.
            </p>
            <p className="footer__reseller">
              Official reseller · GNC · C9 Nutrition · Outlast Labz
            </p>
            <Link className="footer__about" href="/info/about">
              About us
            </Link>
          </div>
          <nav aria-label="Help">
            <h4>Help</h4>
            <ul>
              <li>
                <Link href="/track">Track Your Order</Link>
              </li>
              <li>
                <Link href="/info/faq">FAQs</Link>
              </li>
              <li>
                <Link href="/info/contact">Contact Us</Link>
              </li>
              <li>
                <Link href="/info/authenticity">Verify Authenticity</Link>
              </li>
              <li>
                <Link href="/info/grievance">Grievance Redressal</Link>
              </li>
            </ul>
          </nav>
          <nav aria-label="Policies">
            <h4>Policies</h4>
            <ul>
              <li>
                <Link href="/info/shipping">Shipping Policy</Link>
              </li>
              <li>
                <Link href="/info/returns">Cancellation &amp; Refund Policy</Link>
              </li>
              <li>
                <Link href="/info/terms">Terms &amp; Conditions</Link>
              </li>
              <li>
                <Link href="/info/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link href="/info/disclaimer">Disclaimer</Link>
              </li>
            </ul>
          </nav>
          <div className="footer__contact">
            <h4>Contact</h4>
            <ul>
              {socials.map((so) => (
                <li key={so.href}>
                  <a className="footer__social" href={so.href} target="_blank" rel="noreferrer">
                    <Icon name={so.kind} size={16} />
                    {so.handle}
                  </a>
                </li>
              ))}
              <li>
                <a href={`mailto:${contact.email.toLowerCase()}`}>{contact.email.toLowerCase()}</a>
              </li>
              <li className="footer__phones">
                {contact.phones.map((p, i) => (
                  <span key={p.tel}>
                    {i > 0 && <span aria-hidden="true"> / </span>}
                    <a href={`tel:${p.tel}`}>{p.label}</a>
                  </span>
                ))}
              </li>
              <li>
                <address>{contact.addressLines.join(" ")}</address>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} Gods Plan Supplement. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
