import { post } from '../http'

/** 实名审核入参（docs/changes/015） */
export interface RealNameAuditPayload {
  action: 'approve' | 'reject'
  /** reject 时必填 */
  reason?: string
}

/**
 * 实名审核（按 users.id，客户与师傅账号通用）
 * 仅 pending 可审，重复审服务端返回 409
 */
export function auditRealName(userId: number, payload: RealNameAuditPayload) {
  return post<{ ok: boolean; real_name_status: string }>(
    `/api/admin/users/${userId}/real-name-audit`,
    payload,
  )
}
