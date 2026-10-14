/**
 * pages/index/index.js
 * 职责：首页（发单视角，tabBar）。
 *  - GET /api/home → banners/categories/notice
 *  - 顶部「发单 | 接单」切换（docs/changes/010，55飞手同款结构）：发单=本页；接单=独立大厅页
 *  - 类目网格 → order-create?category_id=x；「自定义」→ order-create?custom=1
 *  - 接单大厅已页面化（pages/hall，docs/changes/009/010）
 */
const { get, isLogin } = require('../../utils/request');
const { money } = require('../../utils/format');

Page({
  data: {
    loading: true,
    notice: '',
    categories: [],
    logged: false
  },

  onLoad() {
    this.fetchHome();
  },

  onShow() {
    const app = getApp();
    app.refreshLoginState();
    this.setData({ logged: isLogin() });
  },

  onPullDownRefresh() {
    this.fetchHome().then(
      () => wx.stopPullDownRefresh(),
      () => wx.stopPullDownRefresh()
    );
  },

  /* —— 首页数据 —— */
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
      })
      .catch(() => this.setData({ loading: false }));
  },

  /* —— 顶部发单/接单切换 —— */
  goHall() {
    wx.navigateTo({ url: '/pages/hall/hall' });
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
  goLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },
  noop() {}
});
