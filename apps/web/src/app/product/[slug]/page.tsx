import { Suspense } from 'react';
import { Product } from '../../../features/catalog/index.ts';

export default function ProductPage() {
  return (
    <Suspense fallback={null}>
      <Product />
    </Suspense>
  );
}
