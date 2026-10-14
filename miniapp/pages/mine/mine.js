/**
 * pages/mine/mine.js
 * 职责：我的（tabBar，55飞手式结构 docs/changes/015）。
 *  - 头部：头像+昵称+实名徽章（点击进实名页）+ 评分行（点击进评分优化）+ 右上消息铃铛
 *  - 身份卡：我要发单 / 我要接单 + 切换身份（页内行为按角色分流）
 *  - 常用：服务主页 / 作业设备 / 服务资质 / 服务范围 / 需求偏好 / 实名认证
 *  - 消息通知卡片：未开启时常驻（关闭后下次进入仍显示，docs/changes/011）
 *  - 师傅钱包+统计；客户我的发布；其他：消息中心/平台规则/入驻/切换角色/设置
 */
const { get, isLogin, logout, setUser } = require('../../utils/request');
const { money } = require('../../utils/format');
const { isAccepted, getSubscribeStatus } = require('../../utils/subscribe');
const { BASE_URL } = require('../../config');

Page({
  data: {
    logged: false,
    user: null,
    loading: false,

    // 师傅
    wallet: null,
    stats: null,

    // 客户
    myOrderTotal: 0,

    // 消息中心（🔔 入口角标，0 不显示）
    unreadCount: 0,
    notifyCard: false, // 消息通知卡片（docs/changes/011）

    // 服务主页档案摘要（评分 + 实名状态，docs/changes/015）
    profile: { score: '-', rnStatus: 'none' },

    // 弹层
    popup: '',            // about | role
    avatarUploading: false // 兼容旧数据位（头像更换已移至服务主页，docs/changes/015）
  },

  /** 组装页面用的 user：首字占位 + 头像完整地址（avatar 为 / 开头的相对路径） */
  buildUser(user) {
    if (!user) return null;
    return Object.assign({}, user, {
      _first: (user.name || '客').charAt(0),
      _avatarUrl: user.avatar ? BASE_URL + user.avatar : ''
    });
  },

  onShow() {
    const app = getApp();
    app.refreshLoginState();
    const user = app.globalData.user;
    if (!user || !isLogin()) {
      this.setData({ logged: false, user: null, wallet: null, stats: null, unreadCount: 0 });
      return;
    }
    this.setData({ logged: true, user: this.buildUser(user) });
    // 消息通知卡片：未开启时常驻（关闭仅隐藏本次，docs/changes/011）
    this.refreshNotifyCard();
    // 本地没有头像时，用服务端 /api/auth/me 的 avatar 同步一次
    if (!user.avatar) this.syncProfile();
    this.fetchData();
    this.loadProfile();
    // 消息未读数（onShow 每次刷新，返回本页即同步）
    this.loadUnread();
  },

  /** 消息通知卡片可见性：未成功开启（无授权记录或总开关关闭）即显示 */
  refreshNotifyCard() {
    getSubscribeStatus()
      .then((st) => this.setData({ notifyCard: !isAccepted() || st === 'off' }))
      .catch(() => {});
  },

  /** 卡片关闭/开启回调（仅隐藏本次，下次 onShow 复检） */
  onGuideDone() {
    this.setData({ notifyCard: false });
  },

  /** 服务主页档案摘要：评分 + 实名状态（docs/changes/015） */
  loadProfile() {
    return get('/api/user/profile', null, { silent: true })
      .then((d) => {
        this.setData({
          profile: {
            score: (d && d.score) || 0,
            rnStatus: (d && d.user && d.user.real_name_status) || 'none'
          }
        });
      })
      .catch(() => {});
  },

  /** 未读消息数：GET /api/notifications?unread=1&page=1 → unread_count */
  loadUnread() {
    return get('/api/notifications', { unread: 1, page: 1 }, { silent: true })
      .then((d) => this.setData({ unreadCount: (d && d.unread_count) || 0 }))
      .catch(() => this.setData({ unreadCount: 0 }));
  },

  /** 同步服务端用户资料（仅本地缺头像时） */
  syncProfile() {
    return get('/api/auth/me', null, { silent: true })
      .then((d) => {
        const srv = d && d.user;
        const local = this.data.user;
        if (!srv || !srv.avatar || !local || local.avatar) return;
        const merged = Object.assign({}, local, { avatar: srv.avatar });
        setUser(merged);
        getApp().globalData.user = merged;
        this.setData({ user: this.buildUser(merged) });
      })
      .catch(() => {});
  },

  onPullDownRefresh() {
    this.fetchData().then(
      () => wx.stopPullDownRefresh(),
      () => wx.stopPullDownRefresh()
    );
  },

  fetchData() {
    const user = this.data.user;
    if (!user) return Promise.resolve();
    this.setData({ loading: true });
    const tasks = [];
    if (user.role === 'worker') {
      tasks.push(this.loadWallet(), this.loadStats());
    } else {
      tasks.push(this.loadCustomerStat());
    }
    return Promise.all(tasks)
      .catch(() => {})
      .then(() => this.setData({ loading: false }));
  },

  loadWallet() {
    return get('/api/wallet', null, { silent: true })
      .then((d) => {
        this.setData({
          wallet: {
            balance: money((d && d.balance) || 0),
            income: money((d && d.income) || 0),
            withdrawn: money((d && d.withdrawn) || 0)
          }
        });
      })
      .catch(() => this.setData({ wallet: null }));
  },

  loadStats() {
    return get('/api/worker/stats', null, { silent: true })
      .then((d) => this.setData({ stats: d || null }))
      .catch(() => this.setData({ stats: null }));
  },

  loadCustomerStat() {
    return get('/api/orders/mine', { role: 'customer', page: 1, page_size: 1 }, { silent: true })
      .then((d) => this.setData({ myOrderTotal: (d && d.total) || 0 }))
      .catch(() => this.setData({ myOrderTotal: 0 }));
  },

  /* —— 登录 / 退出 —— */
  goLogin() {
    if (this.data.logged) return;
    wx.navigateTo({ url: '/pages/login/login' });
  },
  doLogout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      success: (res) => {
        if (!res.confirm) return;
        logout();
        getApp().clearLoginState();
        this.setData({ logged: false, user: null, wallet: null, stats: null, myOrderTotal: 0, unreadCount: 0 });
        wx.showToast({ title: '已退出登录', icon: 'none' });
        setTimeout(() => wx.navigateTo({ url: '/pages/login/login' }), 700);
      }
    });
  },

  /* —— 流水明细：独立页面（docs/changes/009：原弹窗页面化，支持下拉刷新/触底加载） —— */
  openWalletLogs() {
    if (!isLogin()) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }
    wx.navigateTo({ url: '/pages/wallet-logs/wallet-logs' });
  },
  /* —— 弹层 —— */
  openAbout() {
    this.setData({ popup: 'about' });
  },
  openRole() {
    this.setData({ popup: 'role' });
  },
  closePopup() {
    this.setData({ popup: '' });
  },
  stopnoop() {},

  /* —— 其它跳转 —— */
  goMessage() {
    if (!isLogin()) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }
    wx.navigateTo({ url: '/pages/message/message' });
  },
  goWorkerApply() {
    if (!isLogin()) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }
    wx.navigateTo({ url: '/pages/worker-apply/worker-apply' });
  },
  /* —— 切换角色演示（演示账号角色固定，引导注册另一角色） —— */
  switchRoleDemo() {
    const user = this.data.user;
    if (!user) {
      this.goLogin();
      return;
    }
    if (user.role === 'customer') {
      wx.showModal({
        title: '切换角色',
        content: '该账号为客户账号。如需体验师傅端（抢单/完工/钱包），可注册一个师傅账号。',
        confirmText: '注册师傅',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) this.goRegisterWorker();
        }
      });
    } else if (user.role === 'worker') {
      wx.showModal({
        title: '切换角色',
        content: '该账号为师傅账号。如需体验客户端（下单/评价），可注册一个客户账号。',
        confirmText: '注册客户',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) wx.navigateTo({ url: '/pages/login/login' });
        }
      });
    } else {
      wx.showModal({ title: '切换角色', content: '当前为运营账号，暂不支持切换。', showCancel: false });
    }
  },
  goRegisterWorker() {
    wx.navigateTo({ url: '/pages/login/login' });
  },
  goOrders() {
    wx.switchTab({ url: '/pages/order-list/order-list' });
  },

  /* —— 身份卡主行动（按角色分流，docs/changes/015） —— */
  goCreate() {
    if (!isLogin()) {
      this.goLogin();
      return;
    }
    const role = (this.data.user && this.data.user.role) || 'customer';
    if (role === 'worker') {
      // 我要接单 → 首页切到接单视图（storage 传模式，index onShow 恢复）
      try { wx.setStorageSync('jp_index_mode', 'take'); } catch (e) { /* 忽略 */ }
      wx.switchTab({ url: '/pages/index/index' });
    } else if (role === 'admin') {
      this.goMessage();
    } else {
      wx.navigateTo({ url: '/pages/order-create/order-create' });
    }
  },

  /* —— 常用格子 / 头部入口（docs/changes/015） —— */
  goProfile() {
    if (!isLogin()) { this.goLogin(); return; }
    wx.navigateTo({ url: '/pages/profile/profile' });
  },
  goOptimize() {
    if (!isLogin()) { this.goLogin(); return; }
    wx.navigateTo({ url: '/pages/profile-optimize/profile-optimize' });
  },
  goRealName() {
    if (!isLogin()) { this.goLogin(); return; }
    wx.navigateTo({ url: '/pages/real-name/real-name' });
  },
  goDevices() {
    if (!isLogin()) { this.goLogin(); return; }
    wx.navigateTo({ url: '/pages/profile-devices/profile-devices' });
  },
  goCredentials() {
    if (!isLogin()) { this.goLogin(); return; }
    wx.navigateTo({ url: '/pages/profile-credentials/profile-credentials' });
  },
  goRegion() {
    if (!isLogin()) { this.goLogin(); return; }
    wx.navigateTo({ url: '/pages/profile-region/profile-region' });
  },
  goPrefs() {
    if (!isLogin()) { this.goLogin(); return; }
    wx.navigateTo({ url: '/pages/profile-prefs/profile-prefs' });
  },
  goRules() {
    wx.navigateTo({ url: '/pages/rules/rules' });
  }
});
