import type { NextFunction, Response } from 'express';
import { User } from '../../db/models';
import { parseAdminPages, type AdminPageKey } from '../../constant/admin-page.constant';
import { forbidden, unauthorized } from '../../util/response';
import type { AuthedRequest } from '../../types';

/** 普通管理员页面权限：超级管理员直接放行，其他运营按 users.admin_pages 判断 */
export function requireAdminPage(pageKey: AdminPageKey) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (req.user.role === 'super_admin') return next();
    if (req.user.role !== 'admin') return next(forbidden('无权访问该页面'));
    try {
      const user = await User.findByPk(req.user.id, { attributes: ['admin_pages'] });
      const pages = parseAdminPages(user?.admin_pages);
      if (!pages.includes(pageKey)) return next(forbidden('无权访问该页面'));
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
