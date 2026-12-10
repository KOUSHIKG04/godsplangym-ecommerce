"use client";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container empty" style={{ minHeight: "60vh", alignContent: "center" }}>
      <span className="display gold" style={{ fontSize: 160, lineHeight: 0.9 }}>
        404
      </span>
      <h2>THIS PAGE ISN’T PART OF THE PLAN</h2>
      <p className="muted">The page you’re looking for doesn’t exist or has moved.</p>
      <Link href="/" className="btn btn--gold">
        Back to home
      </Link>
    </div>
  );
}
