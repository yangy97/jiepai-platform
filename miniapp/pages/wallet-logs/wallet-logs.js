/**
 * pages/wallet-logs/wallet-logs.js
 * 钱包流水明细（独立页面，docs/changes/009：原「我的」弹窗页面化）
 *  - GET /api/wallet/logs?page=&page_size= 分页（下拉刷新 / 触底加载更多）
 */
const { get } = require('../../utils/request');
const { money, walletTypeText, formatTime } = require('../../utils/format');

const PAGE_SIZE = 20;

Page({
  data: {
    loading: true,
    list: [],
    page: 1,
    total: 0,
    hasMore: true
  },

  onLoad() {
    this.reload();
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

  reload() {
    this.setData({ page: 1, hasMore: true, list: [], loading: true });
    return this.fetch(1, false);
  },
  loadMore() {
    if (!this.data.hasMore || this.data.loading) return Promise.resolve();
    return this.fetch(this.data.page + 1, true);
  },
  fetch(page, append) {
    return get('/api/wallet/logs', { page, page_size: PAGE_SIZE })
      .then((d) => {
        const mapped = ((d && d.list) || []).map((l) =>
          Object.assign({}, l, {
            _typeText: walletTypeText(l.type),
            _amount: (Number(l.amount) > 0 ? '+' : '') + money(l.amount),
            _neg: Number(l.amount) < 0,
            _time: formatTime(l.created_at)
          })
        );
        const list = append ? this.data.list.concat(mapped) : mapped;
        const total = (d && d.total) || list.length;
        this.setData({
          loading: false,
          list,
          page,
          total,
          hasMore: list.length < total
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  /* 点条目：有订单号则跳订单详情 */
  onTapItem(e) {
    const id = e.currentTarget.dataset.order;
    if (id) {
      wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + id });
    }
  }
});
