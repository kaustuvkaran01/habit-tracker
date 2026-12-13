import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { PRO_ACCESS, purchaseAdapter, type Entitlement } from '../data/pro-access';

// Temporary product-review access in Expo Go and development clients.
const proPreview = __DEV__;

const AccessContext = createContext<Entitlement>({ status: 'loading' });
export function ProAccessProvider({ children }: { children: ReactNode }) {
  const [access, setAccess] = useState<Entitlement>(proPreview ? PRO_ACCESS : { status: 'loading' });
  useEffect(() => {
    if (proPreview) return;
    let active = true;
    void purchaseAdapter.read().then(value => { if (active) setAccess(value); })
      .catch(() => { if (active) setAccess({ status: 'unavailable' }); });
    return () => { active = false; };
  }, []);
  return <AccessContext.Provider value={access}>{children}</AccessContext.Provider>;
}
export function useProAccess() { return useContext(AccessContext); }
