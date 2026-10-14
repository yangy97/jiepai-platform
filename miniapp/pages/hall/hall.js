/**
 * pages/hall/hall.js
 * 接单大厅（独立页面，docs/changes/009/010：原首页内嵌视图页面化）
 *  - GET /api/orders?status=pending&page=&page_size=（下拉刷新 / 触底加载更多）
 *  - POST /api/orders/:id/accept 抢单
 *  - 顶部「发单 | 接单」切换：接单=当前页；发单=回首页（55飞手同款结构，主题保持橙色）
 */
const { get, post, isLogin } = require('../../utils/request');
const { money, statusInfo } = require('../../utils/format');

const PAGE_SIZE = 10;

Page({
  data: {
    logged: false,
    loading: false,
    list: [],
    page: 1,
    total: 0,
    hasMore: true,
    grabbingId: 0
  },

  onShow() {
    const app = getApp();
    app.refreshLoginState();
    this.setData({ logged: !!app.globalData.user });
    // 首次进入 / 从登录页返回 → 加载
    if (this.data.list.length === 0) this.reload();
  },

  onPullDownRefresh() {
    this.reload().then(
      () => wx.stopPullDownRefresh(),
      () => wx.stopPullDownRefresh()
    );
  },

  onReachBottom() {
    this.loadMore();
  },

  /* —— 顶部发单/接单切换 —— */
  switchMode() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  goLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  /* —— 列表 —— */
  reload() {
    this.setData({ page: 1, hasMore: true, list: [] });
    return this.load(false);
  },
  loadMore() {
    if (!this.data.hasMore || this.data.loading) return Promise.resolve();
    return this.load(true);
  },
  load(append) {
    if (this.data.loading) return Promise.resolve();
    const page = append ? this.data.page + 1 : 1;
    this.setData({ loading: true });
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
          loading: false,
          list: next,
          page,
          total,
          hasMore: next.length < total
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  /* —— 交互 —— */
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
  }
});
