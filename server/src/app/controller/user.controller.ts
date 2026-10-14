/**
 * 用户接口：头像上传（微信头像昵称能力）+ 服务主页档案 + 实名（docs/changes/015）
 */
import { ok, asyncHandler } from '../../util/express-helper';
import * as userService from '../service/user.service';

export default (router: import('express').Router) => {
  // multipart 字段名固定为 file（小程序 wx.uploadFile 的 name）
  router.post(
    '/user/avatar',
    userService.upload.single('file'),
    asyncHandler(async (req, res) => {
      ok(res, await userService.saveAvatar(req.user!.id, req.file));
    }),
  );

  // ---------- 服务主页档案 ----------
  router.get('/user/profile', asyncHandler(async (req, res) => {
    ok(res, await userService.getProfile(req.user!.id));
  }));

  router.put('/user/profile', asyncHandler(async (req, res) => {
    ok(res, await userService.updateProfile(req.user!.id, req.body || {}));
  }));

  // ---------- 实名认证 ----------
  router.post('/user/real-name', asyncHandler(async (req, res) => {
    ok(res, await userService.realNameSubmit(req.user!.id, req.body || {}));
  }));

  // ---------- 作业设备 ----------
  router.get('/user/devices', asyncHandler(async (req, res) => {
    ok(res, await userService.listDevices(req.user!.id));
  }));

  router.post('/user/devices', asyncHandler(async (req, res) => {
    ok(res, await userService.addDevice(req.user!.id, req.body || {}));
  }));

  router.delete('/user/devices/:id', asyncHandler(async (req, res) => {
    ok(res, await userService.deleteDevice(req.user!.id, Number(req.params.id)));
  }));

  // ---------- 服务资质 ----------
  router.get('/user/credentials', asyncHandler(async (req, res) => {
    ok(res, await userService.listCredentials(req.user!.id));
  }));

  router.post('/user/credentials', asyncHandler(async (req, res) => {
    ok(res, await userService.addCredential(req.user!.id, req.body || {}));
  }));

  router.delete('/user/credentials/:id', asyncHandler(async (req, res) => {
    ok(res, await userService.deleteCredential(req.user!.id, Number(req.params.id)));
  }));
};
