import { createContext, useContext } from 'react';
import type { DB, User } from '../types';
import { useDB } from '../services/storage';
import { siteIdsFor } from './permissions';

export const UserContext = createContext<User>(null!);
export const useUser = () => useContext(UserContext);

/** Data, current user, name lookups and the sites this user may see. */
export function useApp() {
  const db = useDB();
  const user = useUser();
  return { db, user, siteIds: siteIdsFor(db, user), ...lookups(db) };
}
export function lookups(db: DB) {
  const by = <T extends { id: string }>(list: T[]) => { const m = new Map(list.map((x) => [x.id, x])); return (id: string) => m.get(id); };
  const site = by(db.sites), vendor = by(db.vendors), material = by(db.materials), contractor = by(db.contractors), user = by(db.users), order = by(db.orders), request = by(db.requests);
  return {
    site, vendor, material, contractor, order, request,
    siteName: (id: string) => site(id)?.name ?? '—',
    vendorName: (id: string) => vendor(id)?.name ?? '—',
    materialName: (id: string) => material(id)?.name ?? '—',
    unit: (id: string) => material(id)?.unit ?? '',
    contractorName: (id: string) => contractor(id)?.name ?? '—',
    userName: (id: string) => (id === 'vendor' ? 'Vendor (online)' : user(id)?.name ?? '—'),
  };
}
