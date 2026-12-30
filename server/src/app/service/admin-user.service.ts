/** 普通管理员账号与页面权限管理（仅超级管理员调用，docs/changes/031） */
import bcrypt from 'bcryptjs';
import { User } from '../../db/models';
import { badRequest, conflict, notFound } from '../../util/response';
import {
  ADMIN_PAGE_KEYS,
  parseAdminPages,
  stringifyAdminPages,
  type AdminPageKey,
} from '../../constant/admin-page.constant';

function publicAdmin(user: User) {
  return {
    id: user.id,
    phone: user.phone,
    name: user.name,
    status: user.status,
    admin_pages: parseAdminPages(user.admin_pages),
    created_at: user.created_at,
  };
}

async function mustAdmin(id: number): Promise<User> {
  const user = await User.findByPk(id);
  if (!user || user.role !== 'admin') throw notFound('普通管理员不存在');
  return user;
}

function normalizePages(input: unknown): AdminPageKey[] {
  const raw = Array.isArray(input)
    ? input.map((item) => String(item).trim())
    : String(input || '').split(',');
  const set = new Set(raw.filter((item) => (ADMIN_PAGE_KEYS as readonly string[]).includes(item)));
  const pages = ADMIN_PAGE_KEYS.filter((key) => set.has(key));
  if (!pages.length) throw badRequest('请至少选择一个可见页面');
  return pages;
}

export async function listAdminUsers() {
  const users = await User.findAll({ where: { role: 'admin' }, order: [['id', 'DESC']] });
  return { list: users.map(publicAdmin) };
}

export async function createAdminUser(input: Record<string, any>) {
  const phone = String(input.phone || '').trim();
  const name = String(input.name || '').trim();
  const password = String(input.password || '');
  if (!/^1\d{10}$/.test(phone)) throw badRequest('请输入正确的手机号');
  if (!name) throw badRequest('请输入账号名称');
  if (password.length < 6 || password.length > 32) throw badRequest('密码长度需为 6-32 位');
  const exists = await User.findOne({ where: { phone }, attributes: ['id'] });
  if (exists) throw conflict('该手机号已存在');
  const pages = normalizePages(input.admin_pages);
  const user = await User.create({
    phone,
    name,
    password: bcrypt.hashSync(password, 10),
    role: 'admin',
    admin_pages: stringifyAdminPages(pages),
  });
  return { user: publicAdmin(user) };
}

export async function updateAdminUser(id: number, input: Record<string, any>) {
  const user = await mustAdmin(id);
  const patch: Record<string, any> = {};
  if (input.name !== undefined) {
    const name = String(input.name || '').trim();
    if (!name) throw badRequest('请输入账号名称');
    patch.name = name;
  }
  if (input.status !== undefined) {
    const status = Number(input.status);
    if (status !== 0 && status !== 1) throw badRequest('账号状态不合法');
    patch.status = status;
  }
  if (input.password !== undefined && String(input.password).trim()) {
    const password = String(input.password);
    if (password.length < 6 || password.length > 32) throw badRequest('密码长度需为 6-32 位');
    patch.password = bcrypt.hashSync(password, 10);
  }
  if (Object.keys(patch).length) await user.update(patch);
  return { user: publicAdmin(user) };
}

export async function updateAdminPages(id: number, input: Record<string, any>) {
  const user = await mustAdmin(id);
  const pages = normalizePages(input.admin_pages);
  await user.update({ admin_pages: stringifyAdminPages(pages) });
  return { user: publicAdmin(user) };
}
