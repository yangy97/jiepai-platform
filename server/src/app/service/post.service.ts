/**
 * 圈子（社交媒体）服务（docs/changes/010）
 *  - create：发布（图片 ≤6 张 或 视频 ×1，二者互斥；落库 status=pending 待管理端审核）
 *  - feed：圈子分页（仅 approved；include 作者；当前用户已赞标记）
 *  - likeToggle：点赞/取消（post_likes 唯一键防重 + likes_count 原子增减）
 *  - mine：我的发布（全状态，供作者查看审核结果）
 *  - adminList / audit：管理端审核（通过/驳回带原因；结果站内通知作者）
 *  - mediaUpload / saveMedia：通用媒体上传（图片 ≤5MB / 视频 ≤50MB，落盘 uploads/media）
 */
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { Op, Post, PostLike, User } from '../../db/models';
import { badRequest, notFound, BizError } from '../../util/response';
import { notify } from './notification.service';
import { NOTIFICATION_TYPE } from '../../constant/notification.constant';

export const MAX_CONTENT = 500;
export const MAX_IMAGES = 6;
export const MAX_TAGS = 8;

/* ----------------------------- 媒体上传 ----------------------------- */

/** 媒体存储目录：server/uploads/media（/uploads 静态已由 app.ts 暴露） */
const MEDIA_DIR = path.join(__dirname, '../../../uploads/media');
const IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};
const VIDEO_TYPES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};
const IMAGE_MAX = 5 * 1024 * 1024;   // 图片 5MB
const VIDEO_MAX = 50 * 1024 * 1024;  // 视频 50MB（multer 单文件上限，图片再走严格校验）

if (!fs.existsSync(MEDIA_DIR)) fs.mkdirSync(MEDIA_DIR, { recursive: true });

export const mediaUpload = multer({
  storage: multer.diskStorage({
    destination(req, file, cb) { cb(null, MEDIA_DIR); },
    filename(req, file, cb) {
      const ext = VIDEO_TYPES[file.mimetype] || IMAGE_TYPES[file.mimetype] || 'bin';
      cb(null, `${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`);
    },
  }),
  limits: { fileSize: VIDEO_MAX },
  fileFilter(req, file, cb) {
    if (!IMAGE_TYPES[file.mimetype] && !VIDEO_TYPES[file.mimetype]) {
      return cb(new BizError(400, '仅支持 png/jpg/gif/webp 图片或 mp4/mov 视频', 400));
    }
    cb(null, true);
  },
});

/** 落盘后返回公开 URL（图片另做 5MB 严格校验） */
export function saveMedia(file?: Express.Multer.File | null) {
  if (!file) throw badRequest('未收到上传文件');
  const isVideo = !!VIDEO_TYPES[file.mimetype];
  if (!isVideo && file.size > IMAGE_MAX) {
    fs.unlink(file.path, () => {});
    throw badRequest('图片不能超过 5MB');
  }
  return { url: `/uploads/media/${file.filename}`, type: isVideo ? 'video' : 'image' };
}

/* ----------------------------- 格式化 ----------------------------- */

/** posts 行 → 对外结构（images 解析为数组、tags 拆数组；author 可选） */
export function formatPost(r: Record<string, any>) {
  let images: string[] = [];
  try { images = r.images ? JSON.parse(r.images) : []; } catch { images = []; }
  const author = r.p_user
    ? {
        id: r.p_user.id,
        name: r.p_user.name,
        avatar: r.p_user.avatar,
      }
    : null;
  return {
    id: r.id,
    user_id: r.user_id,
    content: r.content,
    media_type: r.media_type,
    images,
    video: r.video || '',
    location: r.location || '',
    tags: r.tags ? String(r.tags).split(',').filter(Boolean) : [],
    status: r.status,
    reject_reason: r.reject_reason || '',
    likes_count: Number(r.likes_count) || 0,
    author,
    created_at: r.created_at,
  };
}

/* ----------------------------- 小程序端 ----------------------------- */

/** 发布（pending 待审核） */
export async function create(userId: number, input: Record<string, any>) {
  const content = String(input.content ?? '').trim();
  if (!content) throw badRequest('请填写文案');
  if (content.length > MAX_CONTENT) throw badRequest(`文案最多 ${MAX_CONTENT} 字`);

  const mediaType = String(input.media_type ?? 'image') === 'video' ? 'video' : 'image';
  let images: string[] = [];
  let video = '';
  if (mediaType === 'video') {
    video = String(input.video ?? '').trim();
    if (!video) throw badRequest('请上传视频');
  } else {
    images = Array.isArray(input.images) ? input.images.map((s) => String(s).trim()).filter(Boolean) : [];
    if (!images.length) throw badRequest('请上传图片');
    if (images.length > MAX_IMAGES) throw badRequest(`图片最多 ${MAX_IMAGES} 张`);
  }

  const location = String(input.location ?? '').trim().slice(0, 100);
  const tags = Array.isArray(input.tags)
    ? input.tags.map((s) => String(s).trim()).filter(Boolean).slice(0, MAX_TAGS).join(',')
    : '';

  const created = await Post.create({
    user_id: userId,
    content,
    media_type: mediaType,
    images: JSON.stringify(images),
    video,
    location,
    tags,
    status: 'pending',
  });
  // 回读：让 created_at 走 dateStrings（'YYYY-MM-DD HH:mm:ss'），并带出作者信息
  const row = await Post.findByPk(created.id, {
    include: [{ model: User, as: 'p_user', attributes: ['id', 'name', 'avatar'] }],
  });
  return {
    post: formatPost((row as Post).get({ plain: true }) as unknown as Record<string, any>),
    audit: '已提交，审核通过后将在圈子展示',
  };
}

/** 圈子分页（仅 approved；带作者与本人点赞标记） */
export async function feed(userId: number | null, params: Record<string, any> = {}) {
  const p = Math.max(1, Number(params.page) || 1);
  const size = Math.min(50, Math.max(1, Number(params.page_size) || 20));
  const { rows, count } = await Post.findAndCountAll({
    where: { status: 'approved' },
    include: [{ model: User, as: 'p_user', attributes: ['id', 'name', 'avatar'] }],
    order: [['id', 'DESC']],
    limit: size,
    offset: (p - 1) * size,
  });
  const ids = rows.map((r) => r.id);
  let likedSet = new Set<number>();
  if (userId && ids.length) {
    const likes = await PostLike.findAll({
      where: { user_id: userId, post_id: { [Op.in]: ids } },
      attributes: ['post_id'],
      raw: true,
    });
    likedSet = new Set(likes.map((l) => Number((l as unknown as { post_id: number }).post_id)));
  }
  const list = rows.map((r) => {
    const plain = r.get({ plain: true }) as unknown as Record<string, any>;
    return { ...formatPost(plain), liked: likedSet.has(Number(plain.id)) };
  });
  return { list, total: count, page: p, page_size: size };
}

/** 圈子详情：公开浏览，仅返回已通过审核的帖子 */
export async function detail(userId: number | null, postId: number) {
  if (!Number.isInteger(postId) || postId <= 0) throw notFound('帖子不存在');
  const row = await Post.findByPk(postId, {
    include: [{ model: User, as: 'p_user', attributes: ['id', 'name', 'avatar'] }],
  });
  if (!row || row.status !== 'approved') throw notFound('帖子不存在或未通过审核');
  let liked = false;
  if (userId) {
    const like = await PostLike.findOne({ where: { post_id: postId, user_id: userId }, attributes: ['id'] });
    liked = !!like;
  }
  const plain = row.get({ plain: true }) as unknown as Record<string, any>;
  return { post: { ...formatPost(plain), liked } };
 }

/** 我的发布（全状态） */
export async function mine(userId: number, params: Record<string, any> = {}) {
  const p = Math.max(1, Number(params.page) || 1);
  const size = Math.min(50, Math.max(1, Number(params.page_size) || 20));
  const { rows, count } = await Post.findAndCountAll({
    where: { user_id: userId },
    order: [['id', 'DESC']],
    limit: size,
    offset: (p - 1) * size,
  });
  return {
    list: rows.map((r) => formatPost(r.get({ plain: true }) as unknown as Record<string, any>)),
    total: count,
    page: p,
    page_size: size,
  };
}

/** 点赞/取消（重复点 = 取消；仅 approved 可赞） */
export async function likeToggle(userId: number, postId: number) {
  const post = await Post.findByPk(postId, { attributes: ['id', 'status'] });
  if (!post || post.status !== 'approved') throw badRequest('帖子不存在或未通过审核');
  const [like, created] = await PostLike.findOrCreate({
    where: { post_id: postId, user_id: userId },
    defaults: { post_id: postId, user_id: userId },
  });
  if (created) {
    await Post.increment('likes_count', { by: 1, where: { id: postId } });
  } else {
    await like.destroy();
    await Post.decrement('likes_count', { by: 1, where: { id: postId } });
  }
  const fresh = await Post.findByPk(postId, { attributes: ['likes_count'] });
  return { liked: created, likes_count: fresh ? fresh.likes_count : 0 };
}

/* ----------------------------- 管理端审核 ----------------------------- */

/** 审核列表：状态筛选 + 文案关键词 + 作者信息 */
export async function adminList(params: Record<string, any> = {}) {
  const p = Math.max(1, Number(params.page) || 1);
  const size = Math.min(50, Math.max(1, Number(params.page_size) || 20));
  const where: Record<string, any> = {};
  const status = String(params.status ?? '').trim();
  if (['pending', 'approved', 'rejected'].includes(status)) where.status = status;
  const keyword = String(params.keyword ?? '').trim();
  if (keyword) where.content = { [Op.like]: `%${keyword}%` };

  const { rows, count } = await Post.findAndCountAll({
    where,
    include: [{ model: User, as: 'p_user', attributes: ['id', 'name', 'phone'] }],
    order: [['id', 'DESC']],
    limit: size,
    offset: (p - 1) * size,
  });
  return {
    list: rows.map((r) => formatPost(r.get({ plain: true }) as unknown as Record<string, any>)),
    total: count,
    page: p,
    page_size: size,
  };
}

/** 审核：approve 通过 / reject 驳回（必填原因）；CAS 仅 pending 可审；结果站内通知作者 */
export async function audit(postId: number, action?: string, reason?: string) {
  if (!['approve', 'reject'].includes(String(action))) throw badRequest('action 不合法（approve/reject）');
  const target = action === 'approve' ? 'approved' : 'rejected';
  const rejectReason = action === 'reject' ? String(reason ?? '').trim().slice(0, 200) : '';
  if (action === 'reject' && !rejectReason) throw badRequest('驳回需填写原因');

  const [affected] = await Post.update(
    { status: target, reject_reason: rejectReason, audit_at: new Date() } as Record<string, any>,
    { where: { id: postId, status: 'pending' } },
  );
  if (!affected) throw new BizError(409, '仅待审核状态可审核（可能已被处理）', 409);

  const post = await Post.findByPk(postId, { attributes: ['user_id', 'content'] });
  if (post) {
    await notify(
      post.user_id,
      null,
      NOTIFICATION_TYPE.post_audit,
      action === 'approve' ? '圈子内容审核通过' : '圈子内容未通过审核',
      action === 'approve'
        ? '您发布的圈子内容已通过审核，已在圈子展示'
        : `未通过原因：${rejectReason}`,
    );
  }
  return { ok: true, status: target };
}
