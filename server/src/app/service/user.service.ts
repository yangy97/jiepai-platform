/**
 * 用户档案服务（docs/changes/015）
 *  - 头像上传（微信「头像昵称填写能力」配套接口）
 *  - GET /api/user/profile：服务主页聚合（档案 + 10 分制完整度评分 + 修改建议）
 *  - PUT /api/user/profile：昵称/服务介绍/能力标签
 *  - POST /api/user/real-name：实名提交（pending，管理端审核）
 *  - 作业设备 / 服务资质：list / add / delete（user 级档案，人人可填）
 */
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { Op, User, Worker, WorkerCredential, WorkerDevice } from '../../db/models';
import { BizError, badRequest, notFound } from '../../util/response';

/** 头像存储目录：server/uploads/avatar */
const AVATAR_DIR = path.join(__dirname, '../../../uploads/avatar');
const ALLOWED: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};
const MAX_SIZE = 2 * 1024 * 1024; // 2MB

if (!fs.existsSync(AVATAR_DIR)) fs.mkdirSync(AVATAR_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, AVATAR_DIR);
  },
  filename(req, file, cb) {
    const ext = ALLOWED[file.mimetype] || 'png';
    const name = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
    cb(null, name);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE },
  fileFilter(req, file, cb) {
    if (!ALLOWED[file.mimetype]) {
      return cb(new BizError(400, '仅支持 png/jpg/gif/webp 图片', 400));
    }
    cb(null, true);
  },
});

/** 保存头像并写库，返回公开用户信息 */
export async function saveAvatar(userId: number, file?: Express.Multer.File | null) {
  if (!file) throw badRequest('请选择头像图片');
  const url = `/uploads/avatar/${file.filename}`;
  try {
    await User.update({ avatar: url }, { where: { id: userId } });
  } catch (err) {
    // 写库失败时清理已落盘文件
    fs.unlink(file.path, () => {});
    throw err;
  }
  // 迁移前为 `SELECT id, phone, name, avatar, role, status FROM users WHERE id = ?`（响应键序须一致）
  const user = await User.findOne({
    where: { id: userId },
    attributes: ['id', 'phone', 'name', 'avatar', 'role', 'status'],
  });
  return { user: user ? user.get({ plain: true }) : null };
}

/* ----------------------------- 服务主页档案（docs/changes/015） ----------------------------- */

/** 服务资质类型（小程序端同款枚举） */
export const CREDENTIAL_TYPES = ['CAAC', 'UTC', '运营合格证', '营业执照', '其他'];

/** 10 分制完整度评分：8 项 × 1.25（头像/姓名/服务介绍/能力标签/设备/资质/服务范围/需求偏好） */
function calcProfileScore(u: Record<string, any>, ctx: { devices: number; credentials: number; region: string; prefs: string }) {
  const checks: Array<{ key: string; text: string; ok: boolean }> = [
    { key: 'avatar', text: '上传专业头像，让需求方快速认识并信任你', ok: !!u.avatar },
    { key: 'name', text: '填写姓名/昵称，让需求方更自然地与你对话', ok: !!String(u.name || '').trim() },
    { key: 'bio', text: '一段生动的服务介绍能让需求方印象深刻', ok: !!String(u.bio || '').trim() },
    { key: 'tags', text: '添加能力标签，让需求方快速发现你的服务价值', ok: !!String(u.tags || '').trim() },
    { key: 'devices', text: '添加作业设备信息（品牌型号、载重、航程等）', ok: ctx.devices > 0 },
    { key: 'credentials', text: '上传服务资质证书（CAAC、UTC、营业执照等），赢得更多信任', ok: ctx.credentials > 0 },
    { key: 'region', text: '完善服务范围，向需求方证明你的实力', ok: !!String(ctx.region || '').trim() },
    { key: 'prefs', text: '设置需求偏好（关注的作业类型），有合适单子第一时间通知你', ok: !!String(ctx.prefs || '').trim() },
  ];
  const done = checks.filter((c) => c.ok).length;
  const score = Math.round((done / checks.length) * 10 * 10) / 10; // 保留 1 位
  return { score, tips: checks.filter((c) => !c.ok).map((c) => ({ key: c.key, text: c.text })) };
}

/** 服务主页聚合数据 */
export async function getProfile(userId: number) {
  const u = await User.findOne({
    where: { id: userId },
    attributes: ['id', 'name', 'avatar', 'bio', 'tags', 'real_name', 'real_name_status'],
  });
  if (!u) throw notFound('用户不存在');
  const plain = u.get({ plain: true }) as unknown as Record<string, any>;

  const [devices, credentials, worker] = await Promise.all([
    WorkerDevice.findAll({ where: { user_id: userId }, order: [['id', 'DESC']], raw: true }),
    WorkerCredential.findAll({ where: { user_id: userId }, order: [['id', 'DESC']], raw: true }),
    Worker.findOne({ where: { user_id: userId }, attributes: ['region', 'pref_categories'] }),
  ]);
  const region = worker ? String((worker as any).region || '') : '';
  const prefs = worker ? String((worker as any).pref_categories || '') : '';
  const { score, tips } = calcProfileScore(plain, {
    devices: devices.length,
    credentials: credentials.length,
    region,
    prefs,
  });

  return {
    user: {
      id: plain.id,
      name: plain.name,
      avatar: plain.avatar,
      bio: plain.bio || '',
      tags: plain.tags ? String(plain.tags).split(',').filter(Boolean) : [],
      real_name: plain.real_name || '',
      real_name_status: plain.real_name_status || 'none',
    },
    score,
    tips,
    devices: devices as unknown as Array<Record<string, any>>,
    credentials: credentials as unknown as Array<Record<string, any>>,
    region,
    pref_categories: prefs ? prefs.split(',').map(Number).filter((n) => n > 0) : [],
    is_worker: !!worker,
    credential_types: CREDENTIAL_TYPES,
  };
}

/** 更新昵称/服务介绍/能力标签 */
export async function updateProfile(userId: number, body: Record<string, any>) {
  const values: Record<string, any> = {};
  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) throw badRequest('昵称不能为空');
    if (name.length > 20) throw badRequest('昵称最多 20 字');
    values.name = name;
  }
  if (body.bio !== undefined) values.bio = String(body.bio).trim().slice(0, 300);
  if (body.tags !== undefined) {
    const tags = Array.isArray(body.tags) ? body.tags.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 8) : [];
    values.tags = tags.join(',');
  }
  if (Object.keys(values).length) await User.update(values, { where: { id: userId } });
  return { ok: true };
}

/** 实名提交（demo 不接公安库；管理端审核） */
export async function realNameSubmit(userId: number, body: Record<string, any>) {
  const realName = String(body.real_name ?? '').trim();
  const idCard = String(body.id_card ?? '').trim().toUpperCase();
  if (realName.length < 2 || realName.length > 15) throw badRequest('姓名长度 2-15 位');
  if (!/^\d{17}[\dX]$/.test(idCard)) throw badRequest('身份证号格式不正确（18 位）');

  const exists = await User.findByPk(userId, { attributes: ['id', 'real_name_status'] });
  if (!exists) throw notFound('用户不存在');
  if (exists.real_name_status === 'approved') throw badRequest('已实名，无需重复提交');
  if (exists.real_name_status === 'pending') throw badRequest('实名审核中，请耐心等待');

  await User.update(
    { real_name: realName, id_card: idCard, real_name_status: 'pending', real_name_reason: '' } as Record<string, any>,
    { where: { id: userId } },
  );
  return { status: 'pending', real_name: realName };
}

/* ----------------------------- 作业设备 ----------------------------- */

export async function listDevices(userId: number) {
  const rows = await WorkerDevice.findAll({ where: { user_id: userId }, order: [['id', 'DESC']], raw: true });
  // raw:true 直接返回普通对象（无 .get 方法）
  return { list: rows as unknown as Array<Record<string, any>> };
}

export async function addDevice(userId: number, body: Record<string, any>) {
  const brand = String(body.brand ?? '').trim();
  const model = String(body.model ?? '').trim();
  if (!brand) throw badRequest('请填写设备品牌');
  if (!model) throw badRequest('请填写设备型号');
  const maxLoad = String(body.max_load ?? '').trim();
  const maxRange = String(body.max_range ?? '').trim();
  if (maxLoad && !/^\d+(\.\d+)?$/.test(maxLoad)) throw badRequest('最大载重需为数字（公斤）');
  if (maxRange && !/^\d+(\.\d+)?$/.test(maxRange)) throw badRequest('最大飞行距离需为数字（公里）');
  const created = await WorkerDevice.create({
    user_id: userId,
    brand,
    model,
    max_load: maxLoad,
    max_range: maxRange,
    remark: String(body.remark ?? '').trim().slice(0, 255),
  });
  return { device: created.get({ plain: true }) };
}

export async function deleteDevice(userId: number, id: number) {
  const row = await WorkerDevice.findByPk(id, { attributes: ['id', 'user_id'] });
  if (!row || row.user_id !== userId) throw notFound('设备不存在');
  await row.destroy();
  return { ok: true };
}

/* ----------------------------- 服务资质 ----------------------------- */

export async function listCredentials(userId: number) {
  const rows = await WorkerCredential.findAll({ where: { user_id: userId }, order: [['id', 'DESC']], raw: true });
  // raw:true 直接返回普通对象（无 .get 方法）
  return { list: rows as unknown as Array<Record<string, any>> };
}

export async function addCredential(userId: number, body: Record<string, any>) {
  const ctype = String(body.ctype ?? '').trim();
  if (!CREDENTIAL_TYPES.includes(ctype)) throw badRequest('资质类型不合法');
  const title = String(body.title ?? '').trim();
  const image = String(body.image ?? '').trim();
  if (!image) throw badRequest('请上传证书照片');
  const created = await WorkerCredential.create({
    user_id: userId,
    ctype,
    title: title.slice(0, 100),
    image,
  });
  return { credential: created.get({ plain: true }) };
}

export async function deleteCredential(userId: number, id: number) {
  const row = await WorkerCredential.findByPk(id, { attributes: ['id', 'user_id'] });
  if (!row || row.user_id !== userId) throw notFound('资质不存在');
  await row.destroy();
  return { ok: true };
}

export { upload, AVATAR_DIR };
