import { Suspense } from 'react';
import { Order } from '../../../features/orders/index.ts';

export default function OrderPage() {
  return (
    <Suspense fallback={null}>
      <Order />
    </Suspense>
  );
}
