/**
 * pages/profile-optimize/profile-optimize.js
 * 评分优化页（图6，docs/changes/015）
 *  - GET /api/user/profile → score（10 分制完整度）+ tips（未完善项 + 建议）
 *  - 每条建议带「去完善」按钮 → 跳对应子页/编辑区
 */
const { get } = require('../../utils/request');

const TIP_TARGET = {
  avatar: '/pages/profile/profile',
  name: '/pages/profile/profile',
  bio: '/pages/profile/profile',
  tags: '/pages/profile/profile',
  devices: '/pages/profile-devices/profile-devices',
  credentials: '/pages/profile-credentials/profile-credentials',
  region: '/pages/profile-region/profile-region',
  prefs: '/pages/profile-prefs/profile-prefs'
};

Page({
  data: {
    loading: true,
    score: 0,
    tips: []
  },

  onShow() {
    this.fetch();
  },

  onPullDownRefresh() {
    this.fetch().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },

  fetch() {
    this.setData({ loading: true });
    return get('/api/user/profile')
      .then((d) => {
        const tips = ((d && d.tips) || []).map((t) =>
          Object.assign({}, t, { target: TIP_TARGET[t.key] || '/pages/profile/profile' })
        );
        this.setData({
          loading: false,
          score: (d && d.score) || 0,
          tips
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  goTarget(e) {
    const url = e.currentTarget.dataset.target;
    if (!url) return;
    if (url === '/pages/profile/profile') {
      wx.navigateBack(); // 优化页从服务主页进入 → 返回即达编辑区
      return;
    }
    wx.navigateTo({ url });
  }
});
