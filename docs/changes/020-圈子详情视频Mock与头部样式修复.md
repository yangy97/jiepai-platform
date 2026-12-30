# 020 圈子详情、视频 Mock 与头部样式修复

- 日期：2026-12-30
- 状态：已完成
- 涉及端：miniapp / server
- 关联文档：docs/changes/019-圈子可见性修复与头部状态优化.md、docs/API.md

## 需求点

修复圈子接口成功但页面显示失败的问题；优化我的和服务主页顶部裁剪、实名胶囊过大及文字不居中；补充圈子视频演示数据；增加圈子详情接口和富文本详情页。

## 改动明细

| 端 | 文件/目录 | 改动内容 |
|---|---|---|
| miniapp | `utils/format.js` | 补充 `avatarFull` 导出，修复圈子映射时调用不存在函数导致成功响应进入失败态的问题 |
| miniapp | `pages/mine/*` | 头部改为圆角卡片避免顶部贴边裁剪；实名徽章改为 `view + flex` 居中并缩小尺寸 |
| miniapp | `pages/profile/*` | 头部增加顶部间距和圆角；实名徽章居中不换行；已实名隐藏“去认证” |
| miniapp | `pages/circle/*` | 帖子卡片支持点击进入详情；图片预览、视频播放和点赞不触发详情跳转 |
| miniapp | `pages/circle-detail/*` | 新增圈子详情页，支持视频、图片轮播、作者信息、标签、点赞和富文本文案 |
| miniapp | `app.json` | 注册圈子详情页 |
| server | `app/service/post.service.ts` | 新增公开详情查询，仅返回 Approved 帖子并附带当前用户 liked 状态 |
| server | `app/controller/post.controller.ts`、`app/router.ts` | 新增公开 `GET /api/posts/:id`，排除 `/posts/mine` 冲突 |
| server | `db/seed.ts`、`uploads/media/demo-circle-video.mp4` | 新增 1 条视频演示帖和约 20KB 的 MP4 资源 |
| server | `scripts/clear-circle-demo.ts` | 清理脚本同时识别图片帖和视频帖 |
| docs | `docs/API.md` | 补充圈子详情接口说明 |

## 关键决策

- 圈子列表之前接口返回成功但页面失败的根因是 `avatarFull` 未从 `utils/format.js` 导出，映射数据时抛错后被 catch 成加载失败。
- 详情接口公开，但 `/posts/mine` 仍要求登录；公开详情路由通过显式排除 `mine` 避免冲突。
- 富文本详情通过转义后的 HTML 节点展示标题、段落和标签，避免用户文案注入。
- 视频演示资源放在服务端 `uploads/media`，不进入小程序主包。

## 验证记录

- API 回归：123 项通过，0 失败。
- 小程序静态检查：29 个 JS、26 个 JSON、22 个 WXML、23 个 WXSS 全部通过。
- 圈子详情匿名访问：`code=0`，视频帖返回 `media_type=video`。
- 视频静态资源：HTTP 200，文件 20,047 字节。
- 圈子详情页模拟测试：媒体地址、富文本和加载状态通过。
- 清理脚本：7 条演示帖（6 图片 + 1 视频）清理后为 0；重新灌种子恢复为 7，11 个演示资源保留。
- `npm run typecheck`、`bash -n scripts/api-test.sh`、`git diff --check`：通过。
- 未执行微信开发者工具真机/模拟器视觉验收。

## 使用说明

- 圈子列表点击卡片进入详情；图片可预览，视频可播放，点赞需登录。
- 演示数据当前共 7 条，其中 1 条为视频。
- `npm run db:clear-circle-demo` 可清理全部演示帖，`npm --prefix server run db:seed` 可恢复。
- 7010 服务已重启并运行最新代码。
