/**
 * 平台规则接口（挂载于 userRouter：已统一 authRequired，docs/changes/013）
 *  - GET /api/rules?category=   已生效规则（默认规则置顶）
 */
import { ok, asyncHandler } from '../../util/express-helper';
import * as ruleService from '../service/rule.service';

export default (router: import('express').Router) => {
  router.get('/rules', asyncHandler(async (req, res) => {
    ok(res, await ruleService.list(req.query));
  }));
};
