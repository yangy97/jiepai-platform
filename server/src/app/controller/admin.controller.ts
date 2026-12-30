/**
 * 管理端接口 /api/admin/*（admin / super_admin；敏感配置仅 super_admin）
 */
import { ok, asyncHandler } from '../../util/express-helper';
import * as adminService from '../service/admin.service';
import * as orderService from '../service/order.service';
import * as walletService from '../service/wallet.service';
import * as payService from '../service/pay.service';
import * as notificationService from '../service/notification.service';
import * as restrictService from '../service/restrict.service';
import * as postService from '../service/post.service';
import * as ruleService from '../service/rule.service';
import * as adminUserService from '../service/admin-user.service';
import { requireRole } from '../middleware/auth';
import { requireAdminPage } from '../middleware/admin-page';

export default (router: import('express').Router) => {
  const superAdminOnly = requireRole('super_admin');

  // ---------- 概览 ----------
  router.get('/admin/dashboard', requireAdminPage('dashboard'), asyncHandler(async (req, res) => {
    ok(res, await adminService.dashboard());
  }));

  // ---------- 订单 ----------
  router.get('/admin/orders', requireAdminPage('orders'), asyncHandler(async (req, res) => {
    ok(res, await orderService.adminList(req.query));
  }));

  router.get('/admin/orders/:id', requireAdminPage('orders'), asyncHandler(async (req, res) => {
    ok(res, await orderService.adminDetail(Number(req.params.id)));
  }));

  router.post('/admin/orders', requireAdminPage('orders'), asyncHandler(async (req, res) => {
    ok(res, await orderService.adminCreate(req.user!, req.body));
  }));

  router.post('/admin/orders/:id/dispatch', requireAdminPage('orders'), asyncHandler(async (req, res) => {
    ok(res, await orderService.dispatch(Number(req.params.id), req.user!, req.body));
  }));

  router.post('/admin/orders/:id/handling', requireAdminPage('orders'), asyncHandler(async (req, res) => {
    ok(res, await orderService.handling(Number(req.params.id), req.user!, req.body));
  }));

  router.post('/admin/orders/:id/cancel', requireAdminPage('orders'), asyncHandler(async (req, res) => {
    ok(res, await orderService.cancel(Number(req.params.id), req.user!, req.body));
  }));

  // 手动退款（支持部分金额）：body { amount?, reason? } 缺省全额；仅 paid 可退，completed 409
  router.post('/admin/orders/:id/refund', superAdminOnly, asyncHandler(async (req, res) => {
    ok(res, await payService.refund(Number(req.params.id), req.user!, req.body || {}));
  }));

  // ---------- 师傅 ----------
  router.get('/admin/workers', requireAdminPage('workers'), asyncHandler(async (req, res) => {
    ok(res, await adminService.workerList(req.query));
  }));

  router.get('/admin/workers/:id', requireAdminPage('workers'), asyncHandler(async (req, res) => {
    ok(res, await adminService.workerDetail(Number(req.params.id)));
  }));

  router.post('/admin/workers/:id/audit', requireAdminPage('workers'), asyncHandler(async (req, res) => {
    ok(res, await adminService.workerAudit(Number(req.params.id), req.body));
  }));

  router.patch('/admin/workers/:id', requireAdminPage('workers'), asyncHandler(async (req, res) => {
    ok(res, await adminService.workerSetStatus(Number(req.params.id), req.body));
  }));

  // 手动解除接单限制（近 N 单均分过低自动限制后的运营豁免）
  router.post('/admin/workers/:id/unrestrict', requireAdminPage('workers'), asyncHandler(async (req, res) => {
    ok(res, await restrictService.unrestrictWorker(Number(req.params.id)));
  }));

  // ---------- 客户 ----------
  router.get('/admin/customers', requireAdminPage('customers'), asyncHandler(async (req, res) => {
    ok(res, await adminService.customerList(req.query));
  }));

  // 手动解除下单限制
  router.post('/admin/customers/:id/unrestrict', requireAdminPage('customers'), asyncHandler(async (req, res) => {
    ok(res, await restrictService.unrestrictCustomer(Number(req.params.id)));
  }));

  // ---------- 通知（全站分页，运营查看用） ----------
  router.get('/admin/notifications', asyncHandler(async (req, res) => {
    ok(res, await notificationService.adminList(req.query));
  }));

  // ---------- 类目 ----------
  router.get('/admin/categories', requireAdminPage('categories'), asyncHandler(async (req, res) => {
    ok(res, await adminService.categoryList());
  }));

  router.post('/admin/categories', requireAdminPage('categories'), asyncHandler(async (req, res) => {
    ok(res, await adminService.categoryCreate(req.body));
  }));

  router.put('/admin/categories/:id', requireAdminPage('categories'), asyncHandler(async (req, res) => {
    ok(res, await adminService.categoryUpdate(Number(req.params.id), req.body));
  }));

  router.delete('/admin/categories/:id', requireAdminPage('categories'), asyncHandler(async (req, res) => {
    ok(res, await adminService.categoryRemove(Number(req.params.id)));
  }));

  // ---------- 结算 ----------
  router.get('/admin/wallets', requireAdminPage('wallets'), asyncHandler(async (req, res) => {
    ok(res, await walletService.adminWallets(req.query));
  }));

  router.get('/admin/wallet-logs', requireAdminPage('wallets'), asyncHandler(async (req, res) => {
    ok(res, await walletService.adminLogs(req.query));
  }));

  // ---------- 圈子审核（docs/changes/010） ----------
  router.get('/admin/posts', requireAdminPage('posts'), asyncHandler(async (req, res) => {
    ok(res, await postService.adminList(req.query));
  }));

  router.post('/admin/posts/:id/audit', requireAdminPage('posts'), asyncHandler(async (req, res) => {
    ok(res, await postService.audit(Number(req.params.id), req.body && req.body.action, req.body && req.body.reason));
  }));

  // ---------- 平台规则（docs/changes/013） ----------
  router.get('/admin/rules', requireAdminPage('rules'), asyncHandler(async (req, res) => {
    ok(res, await ruleService.adminList(req.query));
  }));

  router.post('/admin/rules', requireAdminPage('rules'), asyncHandler(async (req, res) => {
    ok(res, await ruleService.create(req.user!.id, req.body || {}));
  }));

  router.put('/admin/rules/:id', requireAdminPage('rules'), asyncHandler(async (req, res) => {
    ok(res, await ruleService.update(Number(req.params.id), req.body || {}));
  }));

  router.post('/admin/rules/:id/audit', requireAdminPage('rules'), asyncHandler(async (req, res) => {
    ok(res, await ruleService.audit(Number(req.params.id), req.body && req.body.action, req.body && req.body.reason));
  }));

  router.post('/admin/rules/:id/default', requireAdminPage('rules'), asyncHandler(async (req, res) => {
    ok(res, await ruleService.setDefault(Number(req.params.id)));
  }));

  // ---------- 实名审核（docs/changes/015） ----------
  router.post('/admin/users/:id/real-name-audit', requireAdminPage('workers'), asyncHandler(async (req, res) => {
    ok(res, await adminService.realNameAudit(Number(req.params.id), req.body && req.body.action, req.body && req.body.reason));
  }));

  // ---------- 普通管理员账号与页面权限（仅超级管理员） ----------
  router.get('/admin/admin-users', superAdminOnly, asyncHandler(async (req, res) => {
    ok(res, await adminUserService.listAdminUsers());
  }));

  router.post('/admin/admin-users', superAdminOnly, asyncHandler(async (req, res) => {
    ok(res, await adminUserService.createAdminUser(req.body || {}));
  }));

  router.patch('/admin/admin-users/:id', superAdminOnly, asyncHandler(async (req, res) => {
    ok(res, await adminUserService.updateAdminUser(Number(req.params.id), req.body || {}));
  }));

  router.put('/admin/admin-users/:id/pages', superAdminOnly, asyncHandler(async (req, res) => {
    ok(res, await adminUserService.updateAdminPages(Number(req.params.id), req.body || {}));
  }));
};
