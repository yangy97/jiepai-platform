# 029 Admin 超级管理员与普通管理员权限

- 日期：2026-12-30
- 状态：已完成
- 涉及端：admin / server
- 关联文档：docs/ADMIN_ROLES.md、docs/API.md

## 需求点

梳理 admin 端是否区分超级管理员与普通管理员；若无则补充角色、菜单/Tab 和接口权限，并输出权限说明文档。

## 改动明细

| 端 | 文件/目录 | 改动内容 |
|---|---|---|
| server | `src/types/index.ts`、`db/models/user.model.ts`、`db/schema.sql`、`db/init.ts` | 新增 `super_admin` 角色，支持存量数据库幂等升级 |
| server | `src/db/seed.ts` | 13900000000 升级为超级管理员，新增普通管理员 13900000010 |
| server | `src/util/role.ts` | 新增运营角色判断工具 |
| server | `app/router.ts`、`app/controller/admin.controller.ts` | 管理端默认允许两种运营角色；类目、结算、规则接口仅超级管理员 |
| server | `app/service/order.service.ts`、`pay.service.ts` | 运营代操作和支付查询兼容超级管理员 |
| admin | `api/types.ts`、`env.d.ts`、`router/index.ts` | 路由增加角色元数据与守卫，受限路由重定向概览 |
| admin | `layouts/AdminLayout.vue` | 按角色过滤菜单，顶部展示“超级管理员/普通管理员” |
| admin | `views/LoginView.vue` | 登录允许两种运营角色，展示两组演示账号 |
| admin | `views/order/OrderDetailDrawer.vue` | 操作日志支持“超级管理员”角色文案 |
| docs | `docs/ADMIN_ROLES.md`、`docs/API.md`、`README.md` | 新增权限矩阵、接口说明和演示账号 |

## 关键决策

- 保留现有 `admin` 作为普通管理员，新增 `super_admin` 作为超级管理员，避免破坏已有账号体系。
- 普通管理员负责日常运营：概览、订单、师傅、客户、圈子审核；结算中心、平台规则、服务类目属于敏感配置，仅超级管理员可见可调用。
- 权限同时在前端菜单/路由和后端接口两层执行，前端隐藏不是唯一安全边界。
- 当前未增加管理员账号管理页面，角色通过种子脚本或数据库维护，文档中已说明后续扩展点。

## 验证记录

- `npm run typecheck`（server）：通过。
- `npm run build`（admin）：通过。
- API 回归：131 项通过，0 失败。
- 普通管理员权限实测：概览/订单/圈子 200；结算中心/结算流水/服务类目/平台规则 403。
- 超级管理员权限实测：上述接口均 200。
- `git diff --check`：通过。
- API 回归脚本默认重置了本地数据库，当前已重新灌入种子数据。

## 使用说明

- 超级管理员：13900000000 / admin123
- 普通管理员：13900000010 / admin123
- 普通管理员直接访问受限菜单 URL 会跳回概览页，调用受限接口返回 403。
- 完整权限矩阵见 `docs/ADMIN_ROLES.md`。
