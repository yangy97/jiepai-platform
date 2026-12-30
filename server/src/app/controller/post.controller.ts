/**
 * 圈子接口（浏览公开，发布/点赞需登录，docs/changes/010）
 *  - POST /api/upload/media        multipart 上传图片/视频（字段名 file，wx.uploadFile）
 *  - POST /api/posts               发布（pending 待审核）
 *  - GET  /api/posts               圈子分页（仅 approved）
 *  - GET  /api/posts/mine          我的发布（全状态）
 *  - POST /api/posts/:id/like      点赞/取消
 */
import { ok, asyncHandler } from '../../util/express-helper';
import * as postService from '../service/post.service';

/** 圈子浏览：公开接口，登录时仅用于返回 liked 标记 */
export function publicFeed(router: import('express').Router) {
  router.get('/posts', asyncHandler(async (req, res) => {
    ok(res, await postService.feed(req.user?.id || null, req.query));
  }));
}

/** 圈子详情：公开接口，避免与登录态的 /posts/mine 路由冲突 */
export function publicDetail(router: import('express').Router) {
  router.get('/posts/:id', (req, res, next) => {
    if (req.params.id === 'mine') return next();
    return asyncHandler(async (innerReq, innerRes) => {
      ok(innerRes, await postService.detail(innerReq.user?.id || null, Number(innerReq.params.id)));
    })(req, res, next);
  });
}

export default (router: import('express').Router) => {
  router.post('/upload/media', postService.mediaUpload.single('file'), asyncHandler(async (req, res) => {
    ok(res, postService.saveMedia(req.file));
  }));

  router.post('/posts', asyncHandler(async (req, res) => {
    ok(res, await postService.create(req.user!.id, req.body || {}));
  }));

  router.get('/posts/mine', asyncHandler(async (req, res) => {
    ok(res, await postService.mine(req.user!.id, req.query));
  }));

  router.post('/posts/:id/like', asyncHandler(async (req, res) => {
    ok(res, await postService.likeToggle(req.user!.id, Number(req.params.id)));
  }));
};
