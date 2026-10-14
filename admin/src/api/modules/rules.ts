import { get, post, put } from '../http'
import type { PageQuery, Paginated, PlatformRule } from '../types'

/** 规则列表查询参数 */
export interface RuleQuery extends PageQuery {
  /** pending / approved / rejected，空=全部 */
  status?: string
  /** general / publish / accept / reward，空=全部 */
  category?: string
}

/** 规则新增/编辑入参 */
export interface RulePayload {
  category: string
  title: string
  content: string
}

/** 审核入参 */
export interface RuleAuditPayload {
  action: 'approve' | 'reject'
  /** reject 时必填 */
  reason?: string
}

/** 规则分页列表（全状态） */
export function fetchRules(params: RuleQuery) {
  return get<Paginated<PlatformRule>>('/api/admin/rules', { params })
}

/** 新增规则（落 pending 待审） */
export function createRule(payload: RulePayload) {
  return post<{ rule: PlatformRule }>('/api/admin/rules', payload)
}

/** 编辑规则（重置为 pending 重新审核） */
export function updateRule(id: number, payload: RulePayload) {
  return put<{ id: number; status: string }>(`/api/admin/rules/${id}`, payload)
}

/** 审核：通过 / 驳回（仅 pending 可审） */
export function auditRule(id: number, payload: RuleAuditPayload) {
  return post<{ ok: boolean; status: string }>(`/api/admin/rules/${id}/audit`, payload)
}

/** 设为默认规则（approved 才可设，全表互斥唯一） */
export function setDefaultRule(id: number) {
  return post<{ ok: boolean; id: number }>(`/api/admin/rules/${id}/default`)
}
