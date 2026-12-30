/**
 * pages/index/index.js
 * 职责：首页（tabBar，55飞手式发单/接单页内切换，docs/changes/011）。
 *  - 发单视图：服务搜索 / banner / 类目分组（家政服务 | 无人机作业，docs/changes/012）/ 发布 CTA
 *  - 接单视图：待接订单流（原 pages/hall 逻辑并回：下拉刷新 / 触底分页 / 抢单）
 *  - 顶部发单/接单切换钮：点击后首页视图跟着变化；模式写入 storage，切回首页保持上次模式
 *  - 接单视图顶部：未开启订阅消息时常驻「开启消息通知」卡片（关闭后下次进入仍显示）
 */
const { get, post, isLogin } = require('../../utils/request');
const { money, statusInfo } = require('../../utils/format');
const { isAccepted, getSubscribeStatus } = require('../../utils/subscribe');

const PAGE_SIZE = 10;
const MODE_STORE = 'jp_index_mode';

Page({
  data: {
    mode: 'send', // send 发单 | take 接单（55飞手式页内切换）
    logged: false,
    statusBarHeight: 20,
    capsuleWidth: 88,
    keyword: '',
    searchApplied: false,
    searchCategories: [],
    filteredList: [],

    // —— 发单视图 ——
    loading: true,
    notice: '',
    categories: [],       // 全量（含 group）
    shownCategories: [],  // 当前分组过滤后
    catGroup: 'home',     // home 家政服务 | drone 无人机作业

    // —— 接单视图（原 hall 逻辑）——
    hallLoading: false,
    list: [],
    page: 1,
    total: 0,
    hasMore: true,
    grabbingId: 0,

    // —— 消息通知卡片（docs/changes/011）——
    notifyCard: false
  },

  onLoad() {
    this.initTopLayout();
    this.fetchHome();
  },

  initTopLayout() {
    const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
    let capsuleWidth = 88;
    try {
      const rect = wx.getMenuButtonBoundingClientRect();
      if (rect && rect.width) capsuleWidth = Math.ceil(rect.width + 12);
    } catch (e) { /* 开发者工具不支持时使用默认值 */ }
    this.setData({
      statusBarHeight: (info && info.statusBarHeight) || 20,
      capsuleWidth
    });
  },

  onShow() {
    const app = getApp();
    app.refreshLoginState();
    // 恢复上次模式（mine「我要发单/我要接单」也通过 storage 传模式）
    let mode = '';
    try { mode = wx.getStorageSync(MODE_STORE); } catch (e) { mode = ''; }
    if (mode !== 'send' && mode !== 'take') mode = this.data.mode;
    const modeChanged = mode !== this.data.mode;
    const patch = { logged: isLogin(), mode };
    if (modeChanged) {
      patch.keyword = '';
      patch.searchApplied = false;
      patch.searchCategories = [];
      patch.filteredList = mode === 'take' ? this.data.list : [];
    } else if (mode === 'take' && !this.data.searchApplied) {
      patch.filteredList = this.data.list;
    }
    this.setData(patch);
    this.refreshNotifyCard();
    // 接单视图：从登录页/详情返回且列表为空 → 加载
    if (mode === 'take' && this.data.list.length === 0) this.load(false);
  },

  onPullDownRefresh() {
    const task = this.data.mode === 'take' ? this.reload() : this.fetchHome();
    task.then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.mode === 'take') this.loadMore();
  },

  /* —— 消息通知卡片（未开启时常驻，关闭仅隐藏本次，docs/changes/011） —— */
  refreshNotifyCard() {
    getSubscribeStatus()
      .then((st) => this.setData({ notifyCard: !isAccepted() || st === 'off' }))
      .catch(() => {});
  },
  onGuideDone() {
    this.setData({ notifyCard: false });
  },

  /* —— 55飞手式发单/接单切换：点击后首页视图跟着变化 —— */
  switchMode() {
    const mode = this.data.mode === 'send' ? 'take' : 'send';
    this.setData({
      mode,
      keyword: '',
      searchApplied: false,
      searchCategories: [],
      filteredList: mode === 'take' ? this.data.list : []
    });
    try { wx.setStorageSync(MODE_STORE, mode); } catch (e) { /* 忽略 */ }
    if (mode === 'take' && this.data.list.length === 0) this.load(false);
  },

  /* —— 首页搜索：发单匹配类目，接单筛选已加载订单 —— */
  onSearchInput(e) {
    const keyword = e.detail.value;
    if (this.data.searchApplied && !keyword.trim()) {
      this.clearSearch();
      return;
    }
    this.setData({ keyword });
    if (this.data.searchApplied) this.applySearch();
  },
  onSearch() {
    const keyword = (this.data.keyword || '').trim();
    if (!keyword) {
      wx.showToast({ title: '请输入搜索内容', icon: 'none' });
      return;
    }
    this.setData({ keyword, searchApplied: true });
    this.applySearch();
  },
  clearSearch() {
    this.setData({
      keyword: '',
      searchApplied: false,
      searchCategories: [],
      filteredList: this.data.mode === 'take' ? this.data.list : []
    });
  },
  onEmptyAction() {
    if (this.data.searchApplied) this.clearSearch();
    else this.reload();
  },
  applySearch() {
    const keyword = (this.data.keyword || '').trim().toLowerCase();
    if (!keyword) {
      this.setData({
        searchCategories: [],
        filteredList: this.data.mode === 'take' ? this.data.list : []
      });
      return;
    }
    if (this.data.mode === 'send') {
      const searchCategories = this.data.categories.filter((item) => {
        const text = [item.name, item.description, item.group].filter(Boolean).join(' ').toLowerCase();
        return text.indexOf(keyword) !== -1;
      });
      this.setData({ searchCategories });
      return;
    }
    const filteredList = this.data.list.filter((item) => {
      const text = [item.title, item.category_name, item.address, item.description].filter(Boolean).join(' ').toLowerCase();
      return text.indexOf(keyword) !== -1;
    });
    this.setData({ filteredList });
  },

  /* —— 发单视图：首页数据 —— */
  fetchHome() {
    this.setData({ loading: true });
    return get('/api/home')
      .then((d) => {
        const categories = ((d && d.categories) || []).map((c) =>
          Object.assign({}, c, { min_price_text: money(c.min_price) })
        );
        this.setData({
          loading: false,
          notice: (d && d.notice) || '平台已为您的每一次上门服务投保',
          categories
        });
        this.applyGroup();
        if (this.data.searchApplied) this.applySearch();
      })
      .catch(() => this.setData({ loading: false }));
  },

  /* —— 类目大类分组（docs/changes/012） —— */
  switchGroup(e) {
    const group = e.currentTarget.dataset.group;
    if (!group || group === this.data.catGroup) return;
    this.setData({ catGroup: group });
    this.applyGroup();
  },
  applyGroup() {
    const shown = this.data.categories.filter((c) => (c.group || 'home') === this.data.catGroup);
    this.setData({ shownCategories: shown });
  },

  /* —— 接单视图：列表（原 hall 逻辑） —— */
  reload() {
    this.setData({
      page: 1,
      hasMore: true,
      list: [],
      filteredList: []
    });
    return this.load(false);
  },
  loadMore() {
    if (!this.data.hasMore || this.data.hallLoading) return Promise.resolve();
    return this.load(true);
  },
  load(append) {
    if (this.data.hallLoading) return Promise.resolve();
    const page = append ? this.data.page + 1 : 1;
    this.setData({ hallLoading: true });
    return get('/api/orders', { status: 'pending', page, page_size: PAGE_SIZE })
      .then((d) => {
        const list = ((d && d.list) || []).map((o) =>
          Object.assign({}, o, {
            _statusText: statusInfo(o.status).text,
            _statusCls: statusInfo(o.status).cls,
            _price: money(Number(o.price) > 0 ? o.price : o.budget)
          })
        );
        const next = append ? this.data.list.concat(list) : list;
        const total = (d && d.total) || next.length;
        this.setData({
          hallLoading: false,
          list: next,
          filteredList: this.data.searchApplied ? this.data.filteredList : next,
          page,
          total,
          hasMore: next.length < total
        });
        if (this.data.searchApplied) this.applySearch();
      })
      .catch(() => this.setData({ hallLoading: false }));
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + id });
  },
  grab(e) {
    const id = e.currentTarget.dataset.id;
    if (!isLogin()) {
      this.goLogin();
      return;
    }
    if (this.data.grabbingId) return;
    this.setData({ grabbingId: id });
    post('/api/orders/' + id + '/accept', {})
      .then(() => {
        this.setData({ grabbingId: 0 });
        wx.showToast({ title: '抢单成功', icon: 'success' });
        this.reload();
        setTimeout(() => {
          wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + id });
        }, 700);
      })
      .catch(() => this.setData({ grabbingId: 0 }));
  },

  /* —— 通用跳转 —— */
  goCategory(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/order-create/order-create?category_id=' + id });
  },
  goCustom() {
    wx.navigateTo({ url: '/pages/order-create/order-create?custom=1' });
  },
  goCreate() {
    if (!isLogin()) {
      this.goLogin();
      return;
    }
    wx.navigateTo({ url: '/pages/order-create/order-create' });
  },
  goOrders() {
    wx.switchTab({ url: '/pages/order-list/order-list' });
  },
  goMessage() {
    wx.navigateTo({ url: '/pages/message/message' });
  },
  goRules() {
    wx.navigateTo({ url: '/pages/rules/rules' });
  },
  goLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  }
});
