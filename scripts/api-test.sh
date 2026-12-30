#!/bin/bash
# 接派后端 API 冒烟测试
# 默认会重置数据库以保证结果可重复；加 KEEP_DB=1 跳过重置
set -e
PASS=0; FAIL=0
SRV_DIR="$(cd "$(dirname "$0")/.." && pwd)/server"
BASE=${BASE:-http://127.0.0.1:7010/api}

cd "$SRV_DIR"
if [ -z "$KEEP_DB" ]; then
  echo "--- 重置数据库 ---"
  # 兼容迁移前后：TS 迁移后用 tsx，迁移前用 node
  if [ -f src/db/init.ts ]; then
    npx tsx src/db/init.ts --reset >/dev/null
    npx tsx src/db/seed.ts >/dev/null
  else
    node src/db/init.js --reset >/dev/null
    node src/db/seed.js >/dev/null
  fi
  echo "--- 数据库就绪 ---"
fi

check() { # name expected_fragment actual
  local name="$1" expect="$2" actual="$3"
  if echo "$actual" | grep -q "$expect"; then
    PASS=$((PASS+1)); echo "✅ $name"
  else
    FAIL=$((FAIL+1)); echo "❌ $name"; echo "   期望包含: $expect"; echo "   实际: $(echo $actual | head -c 300)"
  fi
}

j() { python3 -c "import sys,json;d=json.load(sys.stdin);print(eval(sys.argv[1],{'d':d}))" "$1"; }

# --- 登录 ---
ADMIN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13900000000","password":"admin123"}')
check "超级管理员登录" '"role":"super_admin"' "$ADMIN"
AT=$(echo "$ADMIN" | j "d['data']['token']")

NORMAL_ADMIN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13900000010","password":"admin123"}')
check "普通管理员登录" '"role":"admin"' "$NORMAL_ADMIN"
NAT=$(echo "$NORMAL_ADMIN" | j "d['data']['token']")

LIMITED_ADMIN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13900000011","password":"admin123"}')
check "受限体验管理员登录" '"role":"admin"' "$LIMITED_ADMIN"
LAT=$(echo "$LIMITED_ADMIN" | j "d['data']['token']")
LIMITED_PAGES=$(echo "$LIMITED_ADMIN" | python3 -c "import sys,json; print(','.join(json.load(sys.stdin)['data']['user']['admin_pages']))")
if [ "$LIMITED_PAGES" = "dashboard,orders,posts" ]; then PASS=$((PASS+1)); echo "✅ 受限管理员页面权限返回"; else FAIL=$((FAIL+1)); echo "❌ 受限管理员页面权限=$LIMITED_PAGES"; fi

CUST=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13800000001","password":"123456"}')
check "客户登录" '"role":"customer"' "$CUST"
CT=$(echo "$CUST" | j "d['data']['token']")
CUST_ID=$(echo "$CUST" | j "d['data']['user']['id']")

WORK=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13800000011","password":"123456"}')
check "师傅登录(验证码)" '"role":"worker"' "$WORK"
WT=$(echo "$WORK" | j "d['data']['token']")

BADPW=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13900000000","password":"wrong"}')
check "密码错误 401" '"code":401' "$BADPW"

NOAUTH=$(curl -s $BASE/orders/mine)
check "未登录 401" '"code":401' "$NOAUTH"

# --- 首页 / 类目 ---
HOME_DATA=$(curl -s $BASE/home)
check "首页数据" '"categories"' "$HOME_DATA"
POSTS=$(curl -s "$BASE/posts?page=1&page_size=10")
check "圈子公开可见" '"total"' "$POSTS"
POST_ID=$(echo "$POSTS" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['list'][0]['id'])")
VIDEO_ID=$(echo "$POSTS" | python3 -c "import sys,json; print(next(p['id'] for p in json.load(sys.stdin)['data']['list'] if p.get('media_type')=='video'))")
check "圈子详情公开" '"post"' "$(curl -s "$BASE/posts/$POST_ID")"
check "圈子视频详情" '"video"' "$(curl -s "$BASE/posts/$VIDEO_ID")"
check "圈子无效详情 404" '"code":404' "$(curl -s "$BASE/posts/999999")"
CATS=$(curl -s $BASE/categories)
check "类目列表" '"name"' "$CATS"
CID=$(echo "$CATS" | j "d['data']['list'][0]['id']")

# --- 下单 ---
ORDER=$(curl -s -X POST $BASE/orders -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d "{\"category_id\":$CID,\"title\":\"测试-空调清洗\",\"description\":\"两台挂机\",\"address\":\"深圳市南山区测试路1号\",\"expect_at\":\"2026-10-13 10:00:00\",\"budget\":150}")
check "客户下单" '"order_no"' "$ORDER"
OID=$(echo "$ORDER" | j "d['data']['order']['id']")
ST=$(echo "$ORDER" | j "d['data']['order']['status']")

# --- 详情 ---
DETAIL=$(curl -s $BASE/orders/$OID -H "Authorization: Bearer $CT")
check "订单详情(客户)" '"客户提交需求"' "$DETAIL"

OTHER=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13800000002","password":"123456"}')
OT=$(echo "$OTHER" | j "d['data']['token']")
NOSEE=$(curl -s $BASE/orders/$OID -H "Authorization: Bearer $OT")
check "他人不可见 403" '"code":403' "$NOSEE"

# --- 运营派单 ---
WLIST=$(curl -s "$BASE/admin/workers?status=approved" -H "Authorization: Bearer $AT")
check "师傅列表" '"real_name"' "$WLIST"
# 指定派给 13800000011（李建国），保证与后续登录的师傅一致
WID=$(echo "$WLIST" | python3 -c "import sys,json;d=json.load(sys.stdin);print([w['id'] for w in d['data']['list'] if w['phone']=='13800000011'][0])")

DISP=$(curl -s -X POST $BASE/admin/orders/$OID/dispatch -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d "{\"worker_id\":$WID}")
check "运营派单" '"status":"dispatched"' "$DISP"
check "派单指定师傅" '"worker_name":"李建国"' "$DISP"

# --- 非管理员访问管理端 ---
FORBID=$(curl -s $BASE/admin/dashboard -H "Authorization: Bearer $CT")
check "客户访问管理端 403" '"code":403' "$FORBID"
check "普通管理员可访问概览" '"trend"' "$(curl -s $BASE/admin/dashboard -H "Authorization: Bearer $NAT")"
check "普通管理员可访问订单" '"page_size"' "$(curl -s "$BASE/admin/orders?page=1" -H "Authorization: Bearer $NAT")"
check "普通管理员可访问圈子审核" '"total"' "$(curl -s "$BASE/admin/posts?page=1" -H "Authorization: Bearer $NAT")"
check "普通管理员禁止结算中心" '"code":403' "$(curl -s "$BASE/admin/wallets?page=1" -H "Authorization: Bearer $NAT")"
check "普通管理员禁止结算流水" '"code":403' "$(curl -s "$BASE/admin/wallet-logs?page=1" -H "Authorization: Bearer $NAT")"
check "普通管理员禁止服务类目" '"code":403' "$(curl -s $BASE/admin/categories -H "Authorization: Bearer $NAT")"
check "普通管理员禁止平台规则" '"code":403' "$(curl -s "$BASE/admin/rules?page=1" -H "Authorization: Bearer $NAT")"
check "受限管理员可访问订单" '"page_size"' "$(curl -s "$BASE/admin/orders?page=1" -H "Authorization: Bearer $LAT")"
check "受限管理员可访问圈子" '"total"' "$(curl -s "$BASE/admin/posts?page=1" -H "Authorization: Bearer $LAT")"
check "受限管理员禁止师傅页面" '"code":403' "$(curl -s "$BASE/admin/workers?page=1" -H "Authorization: Bearer $LAT")"
check "受限管理员禁止客户页面" '"code":403' "$(curl -s "$BASE/admin/customers?page=1" -H "Authorization: Bearer $LAT")"
check "受限管理员禁止结算页面" '"code":403' "$(curl -s "$BASE/admin/wallets?page=1" -H "Authorization: Bearer $LAT")"

# 超级管理员维护普通管理员账号与页面权限
ADMIN_USERS=$(curl -s $BASE/admin/admin-users -H "Authorization: Bearer $AT")
check "超级管理员可访问账号管理" '"admin_pages"' "$ADMIN_USERS"
check "普通管理员禁止账号管理" '"code":403' "$(curl -s $BASE/admin/admin-users -H "Authorization: Bearer $NAT")"
LIMITED_ID=$(echo "$ADMIN_USERS" | python3 -c "import sys,json; print(next(u['id'] for u in json.load(sys.stdin)['data']['list'] if u['phone']=='13900000011'))")
check "修改管理员页面权限" '"workers"' "$(curl -s -X PUT $BASE/admin/admin-users/$LIMITED_ID/pages -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"admin_pages":["dashboard","workers"]}')"
check "页面权限实时生效-订单禁用" '"code":403' "$(curl -s "$BASE/admin/orders?page=1" -H "Authorization: Bearer $LAT")"
check "页面权限实时生效-师傅启用" '"real_name"' "$(curl -s "$BASE/admin/workers?page=1" -H "Authorization: Bearer $LAT")"
curl -s -X PUT $BASE/admin/admin-users/$LIMITED_ID/pages -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"admin_pages":["dashboard","orders","posts"]}' >/dev/null
NEW_ADMIN=$(curl -s -X POST $BASE/admin/admin-users -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"phone":"13900000012","name":"权限测试管理员","password":"admin123","admin_pages":["dashboard","orders"]}')
check "新增普通管理员" '"phone":"13900000012"' "$NEW_ADMIN"
NEW_ADMIN_ID=$(echo "$NEW_ADMIN" | j "d['data']['user']['id']")
curl -s -X PATCH $BASE/admin/admin-users/$NEW_ADMIN_ID -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"status":0}' >/dev/null
check "停用管理员后登录 401" '"code":401' "$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13900000012","password":"admin123"}')"

# --- 师傅流程 ---
ACC=$(curl -s -X POST $BASE/orders/$OID/accept -H "Authorization: Bearer $WT")
check "师傅接单" '"status":"accepted"' "$ACC"

# 已接单订单不可再派单
DISP2=$(curl -s -X POST $BASE/admin/orders/$OID/dispatch -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d "{\"worker_id\":$WID}")
check "已接单再派单 409" '"code":409' "$DISP2"

ST2=$(curl -s -X POST $BASE/orders/$OID/start -H "Authorization: Bearer $WT")
check "开始服务" '"status":"working"' "$ST2"

FIN=$(curl -s -X POST $BASE/orders/$OID/finish -H "Authorization: Bearer $WT" -H 'Content-Type: application/json' -d '{"price":160,"remark":"清洗完成"}')
check "提交完工" '"status":"finished"' "$FIN"
check "服务费计提" '"service_fee":16' "$FIN"

CONF=$(curl -s -X POST $BASE/orders/$OID/confirm -H "Authorization: Bearer $CT")
check "客户确认完成" '"status":"completed"' "$CONF"

RATE=$(curl -s -X POST $BASE/orders/$OID/rate -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' -d '{"rating":5,"comment":"很专业"}')
check "评价" '"rating":5' "$RATE"

WALLET=$(curl -s $BASE/wallet -H "Authorization: Bearer $WT")
check "师傅钱包入账(124.2+144=268.2)" '"balance":268.2' "$WALLET"

# --- 抢单并发/状态冲突 ---
PENDING=$(curl -s "$BASE/orders?status=pending&page_size=1" -H "Authorization: Bearer $WT")
PID=$(echo "$PENDING" | j "d['data']['list'][0]['id']")
# 先让另一个师傅（13800000012）抢
W2=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"phone":"13800000012","password":"123456"}')
W2T=$(echo "$W2" | j "d['data']['token']")
GRAB=$(curl -s -X POST $BASE/orders/$PID/accept -H "Authorization: Bearer $W2T")
check "师傅抢单" '"status":"accepted"' "$GRAB"
GRAB2=$(curl -s -X POST $BASE/orders/$PID/accept -H "Authorization: Bearer $WT")
check "重复抢单 409" '"code":409' "$GRAB2"

# --- 我的订单 ---
MINE_C=$(curl -s "$BASE/orders/mine?role=customer" -H "Authorization: Bearer $CT")
check "我的订单(客户)" '"total"' "$MINE_C"
MINE_W=$(curl -s "$BASE/orders/mine?role=worker" -H "Authorization: Bearer $WT")
check "我的订单(师傅)" '"total"' "$MINE_W"

# --- 师傅统计 / 档案 ---
STATS=$(curl -s $BASE/worker/stats -H "Authorization: Bearer $WT")
check "师傅统计" '"done"' "$STATS"
PROF=$(curl -s $BASE/worker/profile -H "Authorization: Bearer $WT")
check "师傅档案" '"real_name"' "$PROF"

# --- 管理端 ---
DASH=$(curl -s $BASE/admin/dashboard -H "Authorization: Bearer $AT")
check "看板数据" '"trend"' "$DASH"
check "看板状态分布" '"status_dist"' "$DASH"

ORDD=$(curl -s "$BASE/admin/orders?status=pending&page=1&page_size=5" -H "Authorization: Bearer $AT")
check "管理端订单分页" '"page_size":5' "$ORDD"
ODID=$(echo "$ORDD" | j "d['data']['list'][0]['id']")
ODDET=$(curl -s $BASE/admin/orders/$ODID -H "Authorization: Bearer $AT")
check "管理端订单详情" '"logs"' "$ODDET"

CUSTL=$(curl -s "$BASE/admin/customers?keyword=138" -H "Authorization: Bearer $AT")
check "客户列表" '"total_spent"' "$CUSTL"

CATL=$(curl -s $BASE/admin/categories -H "Authorization: Bearer $AT")
check "管理端类目" '"min_price"' "$CATL"
NEWCAT=$(curl -s -X POST $BASE/admin/categories -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"name":"测试类目","icon":"🧪","min_price":10,"unit":"次","description":"自动化测试","sort":1,"status":1}')
NCID=$(echo "$NEWCAT" | j "d['data']['id']")
UPDCAT=$(curl -s -X PUT $BASE/admin/categories/$NCID -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"name":"测试类目改","icon":"🧪","min_price":20,"unit":"次","sort":1,"status":1}')
check "类目更新返回 id" '"id"' "$UPDCAT"
CATONE=$(curl -s $BASE/admin/categories -H "Authorization: Bearer $AT")
check "类目已更新" '测试类目改' "$CATONE"
DELCAT=$(curl -s -X DELETE $BASE/admin/categories/$NCID -H "Authorization: Bearer $AT")
check "类目删除" '"id"' "$DELCAT"

WALLETS=$(curl -s $BASE/admin/wallets -H "Authorization: Bearer $AT")
check "钱包列表" '"income"' "$WALLETS"
WLOGS=$(curl -s $BASE/admin/wallet-logs -H "Authorization: Bearer $AT")
check "流水列表" '"balance_after"' "$WLOGS"

# --- 师傅审核 ---
AUDIT_REG=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d '{"phone":"13800000097","code":"123456","password":"Audit123!","name":"审核测试师傅","role":"worker"}')
AUDIT_TOKEN=$(echo "$AUDIT_REG" | j "d['data']['token']")
AUDIT_APPLY=$(curl -s -X POST $BASE/worker/apply -H "Authorization: Bearer $AUDIT_TOKEN" -H 'Content-Type: application/json' -d "{\"real_name\":\"审核测试师傅\",\"id_card\":\"440301199001011235\",\"region\":\"宝安区\",\"skills\":[$CID],\"years\":2,\"bio\":\"用于审核回归\"}")
check "临时师傅入驻待审" '"status":"pending"' "$AUDIT_APPLY"
AUDIT_ID=$(echo "$AUDIT_APPLY" | j "d['data']['worker']['id']")
AUD=$(curl -s -X POST $BASE/admin/workers/$AUDIT_ID/audit -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"status":"approved","remark":"资料齐全"}')
check "师傅审核通过" '"status":"approved"' "$AUD"

# --- 入驻申请 ---
# 注册密码须满足复杂度（docs/changes/014）：≥8 位 + 字母/数字/符号
WEAK=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d '{"phone":"13800000098","code":"123456","password":"123456","name":"弱密码","role":"customer"}')
check "弱密码注册被拒" '密码复杂度不足' "$WEAK"
NEWWORKER=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' -d '{"phone":"13800000099","code":"123456","password":"Passw0rd!123","name":"新师傅","role":"worker"}')
NWT=$(echo "$NEWWORKER" | j "d['data']['token']")
APPLY=$(curl -s -X POST $BASE/worker/apply -H "Authorization: Bearer $NWT" -H 'Content-Type: application/json' -d "{\"real_name\":\"新师傅\",\"id_card\":\"440301199001011234\",\"region\":\"宝安区\",\"skills\":[$CID],\"years\":2,\"bio\":\"两年经验\"}")
check "师傅入驻提交" '"status":"pending"' "$APPLY"

# --- 运营代客下单 ---
ADMINORD=$(curl -s -X POST $BASE/admin/orders -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d "{\"customer_phone\":\"13800000003\",\"category_id\":$CID,\"title\":\"运营代下单\",\"address\":\"测试地址\",\"budget\":99}")
check "运营代客下单" '"source":"admin"' "$ADMINORD"

# --- 取消 ---
CANCEL=$(curl -s -X POST $BASE/admin/orders/$PID/cancel -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"reason":"客户改期"}')
check "运营取消订单" '"status":"cancelled"' "$CANCEL"

# --- 自定义服务类型 ---
CUSTOM_ORD=$(curl -s -X POST $BASE/orders -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"custom_category":"宠物寄养上门","title":"猫咪上门喂食","address":"深圳市南山区学府路1号","budget":66,"lat":22.53,"lng":113.94}')
check "自定义类型下单" '"is_custom":true' "$CUSTOM_ORD"
check "自定义类型名回显" '宠物寄养上门' "$CUSTOM_ORD"
check "自定义类型图标" '"category_icon":"📋"' "$CUSTOM_ORD"
check "自定义订单 category_id 为空" '"category_id":null' "$CUSTOM_ORD"

NO_TYPE=$(curl -s -X POST $BASE/orders -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"title":"缺类型","address":"某地","budget":10}')
check "无服务类型 400" '"code":400' "$NO_TYPE"

LONG_TYPE=$(curl -s -X POST $BASE/orders -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d "{\"custom_category\":\"$(python3 -c 'print("字"*31)')\",\"title\":\"超长\",\"address\":\"某地\",\"budget\":10}")
check "自定义类型超30字 400" '"code":400' "$LONG_TYPE"

# 运营代下单也支持自定义类型 + 坐标
ADMIN_CUSTOM=$(curl -s -X POST $BASE/admin/orders -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' \
  -d '{"customer_phone":"13800000002","custom_category":"古琴搬运","title":"乐器搬运","address":"深圳市福田区","budget":300,"lng":114.05,"lat":22.54}')
check "运营代下单-自定义类型" '"is_custom":true' "$ADMIN_CUSTOM"

# --- 服务类型数量（内置 22 个：16 家政 + 6 无人机，docs/changes/012） ---
CAT_ALL=$(curl -s $BASE/categories)
CAT_N=$(echo "$CAT_ALL" | python3 -c "import sys,json;print(len(json.load(sys.stdin)['data']['list']))")
if [ "$CAT_N" = "22" ]; then PASS=$((PASS+1)); echo "✅ 内置 22 个服务类型"; else FAIL=$((FAIL+1)); echo "❌ 服务类型数量=$CAT_N 期望 22"; fi

# --- 类目大类分组（docs/changes/012） ---
check "类目带 group 字段" '"group"' "$CAT_ALL"
DRONE_N=$(echo "$CAT_ALL" | python3 -c "import sys,json;d=json.load(sys.stdin)['data']['list'];print(sum(1 for c in d if c['group']=='drone'))")
if [ "$DRONE_N" = "6" ]; then PASS=$((PASS+1)); echo "✅ 无人机类目 6 个"; else FAIL=$((FAIL+1)); echo "❌ 无人机类目数=$DRONE_N 期望 6"; fi
check "无人机类目含植保飞防" '植保飞防' "$CAT_ALL"

# --- 头像上传（微信头像昵称能力） ---
AV_FILE="$HOME/.cache/opencode-jiepai/_avatar_test.png"
echo 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' | base64 -d > "$AV_FILE"
AV=$(curl -s -X POST $BASE/user/avatar -H "Authorization: Bearer $CT" -F "file=@$AV_FILE;type=image/png")
check "头像上传返回 URL" '/uploads/avatar/' "$AV"
AVURL=$(echo "$AV" | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['user']['avatar'])" 2>/dev/null || echo "")
AV_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:7010$AVURL")
check "头像静态可访问(200)" "200" "$AV_CODE"

NOAV_FILE="$HOME/.cache/opencode-jiepai/_not_image.txt"
echo "这不是图片" > "$NOAV_FILE"
NOAV=$(curl -s -X POST $BASE/user/avatar -H "Authorization: Bearer $CT" -F "file=@$NOAV_FILE;type=text/plain")
check "非图片类型 400" '"code":400' "$NOAV"

NOAUTH_AV=$(curl -s -X POST $BASE/user/avatar -F "file=@$AV_FILE;type=image/png")
check "头像上传未登录 401" '"code":401' "$NOAUTH_AV"

# 头像随 me 返回
ME=$(curl -s $BASE/auth/me -H "Authorization: Bearer $CT")
check "me 返回头像路径" '/uploads/avatar/' "$ME"

# --- 支付（mock 模式：PAY_MOCK=1，占位配置即可跑通） ---
# 1) 新下单默认未支付
P_ORD=$(curl -s -X POST $BASE/orders -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d "{\"category_id\":$CID,\"title\":\"测试-支付流程\",\"address\":\"深圳市南山区支付路8号\",\"budget\":150}")
check "新订单默认待支付" '"pay_status":"unpaid"' "$P_ORD"
PID2=$(echo "$P_ORD" | j "d['data']['order']['id']")

# 2) 未支付不可退款
UNP_REF=$(curl -s -X POST $BASE/admin/orders/$PID2/refund -H "Authorization: Bearer $AT")
check "未支付退款 409" '无需退款' "$UNP_REF"
check "普通管理员禁止手动退款" '"code":403' "$(curl -s -X POST $BASE/admin/orders/$PID2/refund -H "Authorization: Bearer $NAT")"

# 3) 发起支付（mock 直接成功）
PAY1=$(curl -s -X POST $BASE/pay/orders/$PID2 -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' -d '{"code":""}')
check "支付成功 mock" '"mock":true' "$PAY1"
check "支付后 paid" '"pay_status":"paid"' "$PAY1"
TXN=$(echo "$PAY1" | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['order']['transaction_id'])")
case "$TXN" in MOCK*) PASS=$((PASS+1)); echo "✅ 交易号 MOCK 前缀";; *) FAIL=$((FAIL+1)); echo "❌ 交易号=$TXN";; esac

# 4) 重复支付 409
PAY2=$(curl -s -X POST $BASE/pay/orders/$PID2 -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' -d '{"code":""}')
check "重复支付 409" '"code":409' "$PAY2"

# 5) 支付状态查询（本人/他人/未登录）
PS=$(curl -s $BASE/pay/orders/$PID2 -H "Authorization: Bearer $CT")
check "支付状态查询" '"pay_status_text":"已支付"' "$PS"
PS403=$(curl -s $BASE/pay/orders/$PID2 -H "Authorization: Bearer $OT")
check "他人查支付状态 403" '"code":403' "$PS403"
PS401=$(curl -s $BASE/pay/orders/$PID2)
check "支付状态未登录 401" '"code":401' "$PS401"

# 6) 订单详情带支付字段
PD=$(curl -s $BASE/orders/$PID2 -H "Authorization: Bearer $CT")
check "详情含支付时间" '"paid_at":"' "$PD"

# 7) 管理端退款 + 重复退款
REF1=$(curl -s -X POST $BASE/admin/orders/$PID2/refund -H "Authorization: Bearer $AT")
check "退款成功" '"pay_status":"refunded"' "$REF1"
RFID=$(echo "$REF1" | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['order']['refund_id'])")
case "$RFID" in MOCKRF*) PASS=$((PASS+1)); echo "✅ 退款单号 MOCKRF 前缀";; *) FAIL=$((FAIL+1)); echo "❌ 退款单号=$RFID";; esac
REF2=$(curl -s -X POST $BASE/admin/orders/$PID2/refund -H "Authorization: Bearer $AT")
check "重复退款 409" '"code":409' "$REF2"

# 8) 管理端列表带支付状态字段
ALIST=$(curl -s "$BASE/admin/orders?page=1" -H "Authorization: Bearer $AT")
check "管理端列表含 pay_status" '"pay_status"' "$ALIST"

# 9) 取消已支付订单 → mock 自动退款
C_ORD=$(curl -s -X POST $BASE/orders -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d "{\"category_id\":$CID,\"title\":\"测试-支付后取消\",\"address\":\"深圳市南山区取消路2号\",\"budget\":88}")
CID2=$(echo "$C_ORD" | j "d['data']['order']['id']")
curl -s -X POST $BASE/pay/orders/$CID2 -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' -d '{"code":""}' >/dev/null
CCANCEL=$(curl -s -X POST $BASE/orders/$CID2/cancel -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' -d '{"reason":"临时有事"}')
check "支付后取消→自动退款" '"pay_status":"refunded"' "$CCANCEL"

# 10) 支付回调不走 JWT（匿名请求返回 400 FAIL 而非 401）
NOTIFY=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/pay/notify -H 'Content-Type: application/json' -d '{"foo":"bar"}')
if [ "$NOTIFY" = "400" ]; then PASS=$((PASS+1)); echo "✅ 匿名回调 400(FAIL 非 401)"; else FAIL=$((FAIL+1)); echo "❌ 匿名回调 HTTP=$NOTIFY 期望 400"; fi

# 11) 种子订单初始化为已支付（模拟线下已付）
SEED_PAID=$(curl -s "$BASE/admin/orders?page=1&status=completed" -H "Authorization: Bearer $AT")
check "已完成种子单已支付" '"pay_status":"paid"' "$SEED_PAID"

# ========================================================================
# 012/013/014/015 回归断言：无人机分组 / 平台规则 / 密码复杂度 / 档案与实名
# ========================================================================

# --- 013 平台规则（小程序侧：仅 approved + 默认置顶） ---
RULES=$(curl -s $BASE/rules -H "Authorization: Bearer $CT")
check "规则列表含默认规则" '"is_default":true' "$RULES"
RULES_N=$(echo "$RULES" | python3 -c "import sys,json;print(len(json.load(sys.stdin)['data']['list']))")
if [ "$RULES_N" -ge 4 ]; then PASS=$((PASS+1)); echo "✅ 默认规则种子 ≥4 条"; else FAIL=$((FAIL+1)); echo "❌ 规则条数=$RULES_N 期望 ≥4"; fi
check "规则未登录 401" '"code":401' "$(curl -s $BASE/rules)"

# 新增规则 → pending
NR=$(curl -s -X POST $BASE/admin/rules -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' \
  -d '{"category":"publish","title":"回归-新规则","content":"回归测试内容"}')
check "新增规则落待审" '"status":"pending"' "$NR"
NID=$(echo "$NR" | j "d['data']['rule']['id']")

# 编辑 → 重置 pending
curl -s -X POST $BASE/admin/rules/$NID/audit -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"action":"approve"}' >/dev/null
UPD=$(curl -s -X PUT $BASE/admin/rules/$NID -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' \
  -d '{"category":"publish","title":"回归-新规则改","content":"改后内容"}')
check "编辑后重置待审" '"status":"pending"' "$UPD"

# 驳回缺原因 400 / 通过 / 重复审 409
check "驳回缺原因 400" '"code":400' "$(curl -s -X POST $BASE/admin/rules/$NID/audit -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"action":"reject"}')"
check "规则审核通过" '"status":"approved"' "$(curl -s -X POST $BASE/admin/rules/$NID/audit -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"action":"approve"}')"
check "规则重复审核 409" '"code":409' "$(curl -s -X POST $BASE/admin/rules/$NID/audit -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"action":"approve"}')"

# 审核通过后小程序可见
check "通过后小程序可见" '回归-新规则改' "$(curl -s $BASE/rules -H "Authorization: Bearer $CT")"

# 设为默认（互斥：新默认生效，旧默认取消）
DEF=$(curl -s -X POST $BASE/admin/rules/$NID/default -H "Authorization: Bearer $AT")
check "设为默认成功" '"ok":true' "$DEF"
DEF_N=$(curl -s $BASE/rules -H "Authorization: Bearer $CT" | python3 -c "import sys,json;print(sum(1 for r in json.load(sys.stdin)['data']['list'] if r['is_default']))")
if [ "$DEF_N" = "1" ]; then PASS=$((PASS+1)); echo "✅ 默认规则全表唯一"; else FAIL=$((FAIL+1)); echo "❌ 默认规则数=$DEF_N 期望 1"; fi

# 未生效规则不出现在小程序列表
curl -s -X POST $BASE/admin/rules -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' \
  -d '{"category":"reward","title":"回归-待审不可见","content":"x"}' >/dev/null
PEND_HITS=$(curl -s $BASE/rules -H "Authorization: Bearer $CT" | grep -c '回归-待审不可见' || true)
if [ "$PEND_HITS" = "0" ]; then PASS=$((PASS+1)); echo "✅ 待审规则小程序不可见"; else FAIL=$((FAIL+1)); echo "❌ 待审规则泄露到小程序"; fi

# --- 014 密码复杂度（注册侧强制，登录不限） ---
WEAK=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"phone":"13800000096","code":"123456","password":"abc12345","name":"弱密码","role":"customer"}')
check "缺符号弱密码被拒" '密码复杂度不足' "$WEAK"
STRONG=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"phone":"13800000095","code":"123456","password":"Abc12345!","name":"强密码","role":"customer"}')
check "合规密码注册成功" '"code":0' "$STRONG"

# --- 015 服务主页档案 ---
PROF=$(curl -s $BASE/user/profile -H "Authorization: Bearer $CT")
check "档案含评分" '"score"' "$PROF"
check "档案含修改建议" '"tips"' "$PROF"
check "档案含资质类型枚举" '"credential_types"' "$PROF"
# id_card 不应透出（敏感字段）
if echo "$PROF" | grep -q '"id_card"'; then FAIL=$((FAIL+1)); echo "❌ 档案泄露 id_card"; else PASS=$((PASS+1)); echo "✅ 档案不含身份证号"; fi

# 昵称/简介/标签（改完复位昵称，避免污染 phase2 的种子昵称断言）
check "更新档案成功" '"ok":true' "$(curl -s -X PUT $BASE/user/profile -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"name":"回归客户","bio":"三年家政经验","tags":["细致","准时","保洁能手"]}')"
curl -s -X PUT $BASE/user/profile -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"name":"王小美"}' >/dev/null

# 实名：格式校验 → 提交 → 审核 → 重复审 409
check "身份证格式错 400" '"code":400' "$(curl -s -X POST $BASE/user/real-name -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"real_name":"王五","id_card":"12345"}')"
RN=$(curl -s -X POST $BASE/user/real-name -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"real_name":"王五","id_card":"440301199001011234"}')
check "实名提交待审" '"status":"pending"' "$RN"
check "实名重复提交 400" '"code":400' "$(curl -s -X POST $BASE/user/real-name -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"real_name":"王五","id_card":"440301199001011234"}')"
check "实名驳回缺原因 400" '"code":400' "$(curl -s -X POST $BASE/admin/users/$CUST_ID/real-name-audit -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"action":"reject"}')"
check "实名审核通过" '"real_name_status":"approved"' "$(curl -s -X POST $BASE/admin/users/$CUST_ID/real-name-audit -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"action":"approve"}')"
check "实名重复审核 409" '"code":409' "$(curl -s -X POST $BASE/admin/users/$CUST_ID/real-name-audit -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' -d '{"action":"approve"}')"
check "客户列表带实名状态" '"real_name_status":"approved"' "$(curl -s "$BASE/admin/customers?page=1" -H "Authorization: Bearer $AT")"

# 作业设备：新增 → 列表 → 参数校验 → 删除
DEV=$(curl -s -X POST $BASE/user/devices -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"brand":"大疆","model":"T100S","max_load":"50","max_range":"20","remark":"双电池"}')
check "设备新增成功" '"device"' "$DEV"
check "设备载重非数字 400" '"code":400' "$(curl -s -X POST $BASE/user/devices -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"brand":"X","model":"Y","max_load":"很重"}')"
DEV_ID=$(echo "$DEV" | j "d['data']['device']['id']")
check "设备列表 1 条" '"大疆"' "$(curl -s $BASE/user/devices -H "Authorization: Bearer $CT")"
check "设备删除" '"ok":true' "$(curl -s -X DELETE $BASE/user/devices/$DEV_ID -H "Authorization: Bearer $CT")"

# 服务资质：类型校验 → 新增 → 删除
check "资质类型不合法 400" '"code":400' "$(curl -s -X POST $BASE/user/credentials -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"ctype":"野鸡证","title":"x","image":"/uploads/x.png"}')"
CRD=$(curl -s -X POST $BASE/user/credentials -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"ctype":"CAAC","title":"视距内驾驶员","image":"/uploads/test/caac.png"}')
check "资质新增成功" '"credential"' "$CRD"
CRD_ID=$(echo "$CRD" | j "d['data']['credential']['id']")
check "资质删除" '"ok":true' "$(curl -s -X DELETE $BASE/user/credentials/$CRD_ID -H "Authorization: Bearer $CT")"

# 服务范围 / 需求偏好（需已入驻）
check "客户设服务范围 400" '"code":400' "$(curl -s -X PUT $BASE/worker/region -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"regions":["广东省 深圳市"]}')"
check "客户设需求偏好 400" '"code":400' "$(curl -s -X PUT $BASE/worker/prefs -H "Authorization: Bearer $CT" -H 'Content-Type: application/json' \
  -d '{"category_ids":[1]}')"
check "师傅设服务范围成功" '"region"' "$(curl -s -X PUT $BASE/worker/region -H "Authorization: Bearer $NWT" -H 'Content-Type: application/json' \
  -d '{"regions":["广东省 深圳市","广东省 广州市"]}')"
check "师傅设服务范围超过 5 个 400" '"code":400' "$(curl -s -X PUT $BASE/worker/region -H "Authorization: Bearer $NWT" -H 'Content-Type: application/json' \
  -d '{"regions":["深圳市","广州市","东莞市","佛山市","珠海市","惠州市"]}')"
check "师傅设需求偏好成功" '"pref_categories"' "$(curl -s -X PUT $BASE/worker/prefs -H "Authorization: Bearer $NWT" -H 'Content-Type: application/json' \
  -d '{"category_ids":[17,18]}')"
check "师傅档案回读偏好" '"is_worker":true' "$(curl -s $BASE/user/profile -H "Authorization: Bearer $NWT")"

# 管理端列表带实名状态（师傅侧，user_id 关联）
check "师傅列表带实名状态" '"real_name_status"' "$(curl -s "$BASE/admin/workers?page=1" -H "Authorization: Bearer $AT")"

# --- 012 管理端类目分组写读 ---
NEW_CAT=$(curl -s -X POST $BASE/admin/categories -H "Authorization: Bearer $AT" -H 'Content-Type: application/json' \
  -d '{"name":"回归-物流无人机","icon":"✈️","min_price":888,"unit":"架次","sort":10,"status":1,"group":"drone"}')
check "管理端建无人机类目" '"id"' "$NEW_CAT"
check "类目列表回读 group" 'drone' "$(curl -s $BASE/admin/categories -H "Authorization: Bearer $AT")"

echo ""
echo "================ 结果：PASS=$PASS FAIL=$FAIL ================"
[ "$FAIL" -eq 0 ]
