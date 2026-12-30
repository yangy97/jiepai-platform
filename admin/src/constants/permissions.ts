/** 管理端页面权限（docs/changes/031） */
export const ADMIN_PAGE_OPTIONS = [
  { key: 'dashboard', label: '概览' },
  { key: 'orders', label: '订单管理' },
  { key: 'workers', label: '师傅管理' },
  { key: 'customers', label: '客户管理' },
  { key: 'posts', label: '圈子审核' },
  { key: 'wallets', label: '结算中心' },
  { key: 'rules', label: '平台规则' },
  { key: 'categories', label: '服务类目' },
] as const

export type AdminPageKey = typeof ADMIN_PAGE_OPTIONS[number]['key']

export const DEFAULT_ADMIN_PAGES: AdminPageKey[] = [
  'dashboard',
  'orders',
  'workers',
  'customers',
  'posts',
]

export function normalizeAdminPages(pages?: unknown): AdminPageKey[] {
  const raw = Array.isArray(pages)
    ? pages.map((item) => String(item))
    : String(pages || '').split(',')
  const allowed = new Set(ADMIN_PAGE_OPTIONS.map((item) => item.key))
  return ADMIN_PAGE_OPTIONS.map((item) => item.key).filter((key) => allowed.has(key) && raw.includes(key))
}

export function userAdminPages(user: { role?: string; admin_pages?: unknown } | null): AdminPageKey[] {
  if (!user || user.role === 'super_admin') return ADMIN_PAGE_OPTIONS.map((item) => item.key)
  const pages = normalizeAdminPages(user.admin_pages)
  return pages.length ? pages : DEFAULT_ADMIN_PAGES
}
