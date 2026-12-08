import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

export function Socials() {
  return (
    <div className="socials">
      <a className="social" href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram"><Icon name="instagram" size={18} /></a>
      <a className="social" href="https://youtube.com" target="_blank" rel="noreferrer" aria-label="YouTube"><Icon name="youtube" size={18} /></a>
      <a className="social" href="https://facebook.com" target="_blank" rel="noreferrer" aria-label="Facebook"><Icon name="facebook" size={18} /></a>
    </div>
  );
}

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__top">
          <div className="footer__brand">
            <img src="/images/logo-full.webp" alt="Gods Plan Supplements" width="220" height="147" />
            <p>Authentic sports nutrition, delivered with faith. Official reseller of GNC, C9 Nutrition &amp; Outlast Labz.</p>
            <Socials />
          </div>
          <div>
            <h4>SHOP</h4>
            <ul>
              <li><Link to="/shop?category=protein">Whey Protein</Link></li>
              <li><Link to="/shop?category=gainers">Mass Gainers</Link></li>
              <li><Link to="/shop?category=pre-workout">Pre-Workout</Link></li>
              <li><Link to="/shop?category=vitamins">Vitamins</Link></li>
              <li><Link to="/shop?sort=discount">Combos &amp; Offers</Link></li>
            </ul>
          </div>
          <div>
            <h4>HELP</h4>
            <ul>
              <li><Link to="/track">Track Order</Link></li>
              <li><Link to="/info/shipping">Shipping Policy</Link></li>
              <li><Link to="/info/returns">Returns &amp; Refunds</Link></li>
              <li><Link to="/info/authenticity">Verify Authenticity</Link></li>
              <li><Link to="/info/faq">FAQs</Link></li>
            </ul>
          </div>
          <div>
            <h4>COMPANY</h4>
            <ul>
              <li><Link to="/info/about">About Gods Plan</Link></li>
              <li><Link to="/shop">Our Brands</Link></li>
              <li><Link to="/info/contact">Contact Us</Link></li>
              <li><Link to="/info/terms">Terms of Service</Link></li>
              <li><Link to="/info/privacy">Privacy Policy</Link></li>
            </ul>
          </div>
          <div>
            <h4>CONTACT</h4>
            <ul>
              <li><a href="mailto:support@godsplan.in">support@godsplan.in</a></li>
              <li><a href="tel:+919876543210">+91 98765 43210</a></li>
              <li>Mon–Sat, 10am–7pm</li>
              <li>Bengaluru, India</li>
            </ul>
          </div>
        </div>
        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} Gods Plan Supplement. All rights reserved.</span>
          <div className="pay-chips">{['UPI', 'VISA', 'MASTERCARD', 'RUPAY', 'COD'].map((p) => <span key={p}>{p}</span>)}</div>
        </div>
      </div>
    </footer>
  );
}
