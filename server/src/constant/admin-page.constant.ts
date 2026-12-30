/** 管理端页面权限键（docs/changes/031） */
export const ADMIN_PAGE_KEYS = [
  'dashboard',
  'orders',
  'workers',
  'customers',
  'posts',
  'wallets',
  'rules',
  'categories',
] as const;

export type AdminPageKey = typeof ADMIN_PAGE_KEYS[number];

export const DEFAULT_ADMIN_PAGES: AdminPageKey[] = [
  'dashboard',
  'orders',
  'workers',
  'customers',
  'posts',
];

export function parseAdminPages(value?: string | null): AdminPageKey[] {
  const set = new Set(String(value || '').split(',').map((item) => item.trim()).filter(Boolean));
  return ADMIN_PAGE_KEYS.filter((key) => set.has(key));
}

export function stringifyAdminPages(pages: AdminPageKey[]): string {
  return ADMIN_PAGE_KEYS.filter((key) => pages.includes(key)).join(',');
}
