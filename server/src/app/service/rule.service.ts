/**
 * 平台规则服务（docs/changes/013）
 *  - 小程序：approved 列表（默认规则置顶，可按分类筛选）
 *  - 管理端：adminList（全状态）/ create / update（编辑重置为待审）/ audit（仅 pending，重复审 409）/ setDefault（互斥唯一）
 */
import { PlatformRule } from '../../db/models';
import { badRequest, notFound, conflict } from '../../util/response';

export const RULE_CATEGORIES = ['general', 'publish', 'accept', 'reward'] as const;

const CATEGORY_TEXT: Record<string, string> = {
  general: '平台总则',
  publish: '发单规则',
  accept: '接单规则',
  reward: '赏罚规则',
};

/** platform_rules 行 → 对外结构 */
export function formatRule(r: Record<string, any>) {
  return {
    id: r.id,
    category: r.category,
    category_text: CATEGORY_TEXT[r.category] || '平台规则',
    title: r.title,
    content: r.content,
    is_default: Number(r.is_default) === 1,
    status: r.status,
    reject_reason: r.reject_reason || '',
    created_by: r.created_by,
    audit_at: r.audit_at || null,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

function checkBody(body: Record<string, any>, requireAll: boolean) {
  const category = String(body.category ?? 'general').trim();
  const title = String(body.title ?? '').trim();
  const content = String(body.content ?? '').trim();
  if (requireAll && !title) throw badRequest('规则标题必填');
  if (requireAll && !content) throw badRequest('规则内容必填');
  if (category && !RULE_CATEGORIES.includes(category as any)) throw badRequest('规则分类不合法');
  if (title.length > 100) throw badRequest('标题最多 100 字');
  return { category: category || 'general', title, content };
}

/* ----------------------------- 小程序端 ----------------------------- */

/** approved 规则列表（默认规则置顶） */
export async function list(params: Record<string, any> = {}) {
  const where: Record<string, any> = { status: 'approved' };
  const category = String(params.category ?? '').trim();
  if (category && RULE_CATEGORIES.includes(category as any)) where.category = category;
  const rows = await PlatformRule.findAll({
    where,
    order: [
      ['is_default', 'DESC'],
      ['id', 'DESC'],
    ],
    raw: true,
  });
  return { list: (rows as unknown as Record<string, any>[]).map(formatRule) };
}

/* ----------------------------- 管理端 ----------------------------- */

/** 全状态分页（状态/分类筛选） */
export async function adminList(params: Record<string, any> = {}) {
  const p = Math.max(1, Number(params.page) || 1);
  const size = Math.min(50, Math.max(1, Number(params.page_size) || 20));
  const where: Record<string, any> = {};
  const status = String(params.status ?? '').trim();
  if (['pending', 'approved', 'rejected'].includes(status)) where.status = status;
  const category = String(params.category ?? '').trim();
  if (RULE_CATEGORIES.includes(category as any)) where.category = category;

  const { rows, count } = await PlatformRule.findAndCountAll({
    where,
    order: [['id', 'DESC']],
    limit: size,
    offset: (p - 1) * size,
  });
  return {
    list: rows.map((r) => formatRule(r.get({ plain: true }) as unknown as Record<string, any>)),
    total: count,
    page: p,
    page_size: size,
  };
}

/** 新增规则（落 pending 待审） */
export async function create(userId: number, body: Record<string, any>) {
  const v = checkBody(body, true);
  const created = await PlatformRule.create({ ...v, created_by: userId });
  return { rule: formatRule(created.get({ plain: true }) as unknown as Record<string, any>) };
}

/** 编辑规则（重置为 pending 重新审核） */
export async function update(id: number, body: Record<string, any>) {
  const exists = await PlatformRule.findByPk(id, { attributes: ['id'] });
  if (!exists) throw notFound('规则不存在');
  const v = checkBody(body, false);
  if (!v.title || !v.content) throw badRequest('标题与内容必填');
  await PlatformRule.update(
    { ...v, status: 'pending', reject_reason: '', audit_at: null } as Record<string, any>,
    { where: { id } },
  );
  return { id: Number(id), status: 'pending' };
}

/** 审核：approve 生效 / reject 驳回（仅 pending 可审） */
export async function audit(id: number, action?: string, reason?: string) {
  if (!['approve', 'reject'].includes(String(action))) throw badRequest('action 不合法（approve/reject）');
  const target = action === 'approve' ? 'approved' : 'rejected';
  const rejectReason = action === 'reject' ? String(reason ?? '').trim().slice(0, 200) : '';
  if (action === 'reject' && !rejectReason) throw badRequest('驳回需填写原因');

  const [affected] = await PlatformRule.update(
    { status: target, reject_reason: rejectReason, audit_at: new Date() } as Record<string, any>,
    { where: { id, status: 'pending' } },
  );
  if (!affected) throw conflict('仅待审核状态可审核（可能已被处理）');
  return { ok: true, status: target };
}

/** 设为默认规则（approved 才可设；全表互斥唯一） */
export async function setDefault(id: number) {
  const rule = await PlatformRule.findByPk(id, { attributes: ['id', 'status'] });
  if (!rule) throw notFound('规则不存在');
  if (rule.status !== 'approved') throw badRequest('仅已生效规则可设为默认');
  await PlatformRule.update({ is_default: 0 }, { where: { is_default: 1 } });
  await PlatformRule.update({ is_default: 1 }, { where: { id } });
  return { ok: true, id: Number(id) };
}
