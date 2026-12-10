import { Suspense } from "react";
import { Shop } from "../../features/catalog/index.ts";

export default function ShopPage() {
  return (
    <Suspense fallback={null}>
      <Shop />
    </Suspense>
  );
}
