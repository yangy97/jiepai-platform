import { get, post } from '../http'
import type { PageQuery, Paginated, Post } from '../types'

/** 圈子列表查询参数 */
export interface PostQuery extends PageQuery {
  /** pending / approved / rejected，空=全部 */
  status?: string
  /** 文案关键词 */
  keyword?: string
}

/** 审核入参 */
export interface PostAuditPayload {
  action: 'approve' | 'reject'
  /** reject 时必填 */
  reason?: string
}

/** 圈子分页列表（含作者信息） */
export function fetchPosts(params: PostQuery) {
  return get<Paginated<Post>>('/api/admin/posts', { params })
}

/** 审核：通过 / 驳回（仅 pending 可审，结果站内通知作者） */
export function auditPost(id: number, payload: PostAuditPayload) {
  return post<{ ok: boolean; status: string }>(`/api/admin/posts/${id}/audit`, payload)
}
