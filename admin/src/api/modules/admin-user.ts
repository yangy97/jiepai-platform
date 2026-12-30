import { get, patch, post, put } from '../http'
import type { AdminUser } from '../types'

export interface AdminUserPayload {
  phone: string
  name: string
  password?: string
  status?: number
  admin_pages: string[]
}

export function fetchAdminUsers() {
  return get<{ list: AdminUser[] }>('/api/admin/admin-users')
}

export function createAdminUser(payload: AdminUserPayload) {
  return post<{ user: AdminUser }>('/api/admin/admin-users', payload)
}

export function updateAdminUser(id: number, payload: Partial<AdminUserPayload>) {
  return patch<{ user: AdminUser }>(`/api/admin/admin-users/${id}`, payload)
}

export function updateAdminUserPages(id: number, adminPages: string[]) {
  return put<{ user: AdminUser }>(`/api/admin/admin-users/${id}/pages`, { admin_pages: adminPages })
}
