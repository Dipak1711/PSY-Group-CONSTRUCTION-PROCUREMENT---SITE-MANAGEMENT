import type { DB } from '../types';

/** Drop-down choices the Owner can edit under Settings → Drop-down Lists. */
export const DEFAULT_LISTS = {
  units: ['Bags', 'KG', 'Bundles', 'Brass', 'PCS', 'Boxes', 'Litres', 'Sheets', 'Metres', 'Tonnes'],
  materialCategories: ['Electrical', 'Cement', 'Steel', 'Aggregates', 'Masonry', 'Tiles', 'Plumbing', 'Finishing', 'Wood'],
  workCategories: ['Electrical', 'Civil / RCC', 'Masonry', 'Plumbing', 'Painting'],
  paymentTerms: ['30 days credit', '21 days credit', '15 days credit', '7 days credit', 'Advance 20%, balance on delivery', 'Payment on delivery'],
  payModes: ['Bank Transfer', 'Cheque', 'UPI', 'Cash'],
};
export type ListKey = keyof typeof DEFAULT_LISTS;
export const LIST_LABELS: Record<ListKey, string> = {
  units: 'Units', materialCategories: 'Material categories', workCategories: 'Contractor work categories',
  paymentTerms: 'Payment terms', payModes: 'Payment modes',
};
export const listOf = (db: DB, key: ListKey) => db.settings?.lists?.[key] ?? DEFAULT_LISTS[key];
export const withValue = (list: string[], value?: string) => (value && !list.includes(value) ? [...list, value] : list);
