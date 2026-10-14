/**
 * pages/circle/circle.js
 * 圈子（社交 feed，tabBar，docs/changes/010）
 *  - GET /api/posts?page=&page_size=（仅管理端审核通过内容；下拉刷新 / 触底加载）
 *  - POST /api/posts/:id/like 点赞/取消（本地乐观更新 liked/likes_count）
 *  - 图片点按预览（previewImage）；视频内嵌 <video> 播放
 *  - 右下悬浮「发布」→ pages/circle-publish（发布进管理端审核）
 */
const { get, post } = require('../../utils/request');
const { avatarFull, formatTime } = require('../../utils/format');

const PAGE_SIZE = 10;

Page({
  data: {
    loading: true,
    list: [],       // 完整列表（分页累积）
    left: [],       // 瀑布流左列
    right: [],      // 瀑布流右列
    page: 1,
    total: 0,
    hasMore: true,
    likingId: 0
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
    this.setData({ page: 1, hasMore: true, list: [], left: [], right: [], loading: true });
    return this.fetch(1, false);
  },
  loadMore() {
    if (!this.data.hasMore || this.data.loading) return Promise.resolve();
    return this.fetch(this.data.page + 1, true);
  },

  fetch(page, append) {
    return get('/api/posts', { page, page_size: PAGE_SIZE })
      .then((d) => {
        const mapped = ((d && d.list) || []).map((p) => {
          const images = p.images || [];
          const tags = p.tags || [];
          const author = p.author || {};
          return Object.assign({}, p, {
            _isVideo: p.media_type === 'video',
            _cover: images[0] || '',
            _previewImages: images,
            _tags: tags.slice(0, 3),
            _time: formatTime(p.created_at),
            _authorAvatar: avatarFull(author.avatar),
            _authorName: author.name || '接派用户'
          });
        });
        const list = append ? this.data.list.concat(mapped) : mapped;
        const total = (d && d.total) || list.length;
        this.setData({
          loading: false,
          list,
          page,
          total,
          hasMore: list.length < total,
          // 瀑布流双列：按序奇偶分列
          left: list.filter((_, i) => i % 2 === 0),
          right: list.filter((_, i) => i % 2 === 1)
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  /* —— 交互 —— */
  preview(e) {
    const item = e.currentTarget.dataset.item;
    if (item && item._previewImages && item._previewImages.length) {
      wx.previewImage({
        current: avatarFull(item._cover),
        urls: item._previewImages.map((u) => avatarFull(u))
      });
    }
  },

  like(e) {
    const id = e.currentTarget.dataset.id;
    if (this.data.likingId) return;
    this.setData({ likingId: id });
    post('/api/posts/' + id + '/like', {})
      .then((d) => {
        this.setData({ likingId: 0 });
        const liked = d && d.liked;
        const likesCount = (d && d.likes_count) || 0;
        const list = this.data.list.map((p) =>
          p.id === id ? Object.assign({}, p, { liked, likes_count: likesCount }) : p
        );
        this.setData({
          list,
          left: list.filter((_, i) => i % 2 === 0),
          right: list.filter((_, i) => i % 2 === 1)
        });
      })
      .catch(() => this.setData({ likingId: 0 }));
  },

  goPublish() {
    wx.navigateTo({ url: '/pages/circle-publish/circle-publish' });
  }
});
