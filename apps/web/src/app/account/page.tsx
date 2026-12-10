import { Suspense } from "react";
import { Account } from "../../features/account/index.ts";

export default function AccountPage() {
  return (
    <Suspense fallback={null}>
      <Account />
    </Suspense>
  );
}
