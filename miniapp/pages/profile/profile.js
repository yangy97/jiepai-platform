/**
 * pages/profile/profile.js
 * 服务主页（图5，docs/changes/015）
 *  - GET /api/user/profile：档案聚合 + 评分 + 修改建议
 *  - 头像上传 / 昵称、服务介绍、能力标签编辑 → PUT /api/user/profile
 *  - 作业设备 / 需求偏好 / 服务范围 / 服务资质 四个子档案入口（+ 卡片）
 *  - 浮动「X 分 立即优化」→ pages/profile-optimize
 */
const { get, put, uploadAvatar } = require('../../utils/request');
const { BASE_URL } = require('../../config');

Page({
  data: {
    loading: true,
    profile: null,
    user: null,
    _avatarUrl: '',
    avatarUploading: false,

    // 服务介绍
    bioDraft: '',
    bioSaving: false,
    // 能力标签
    tagDraft: '',
    tagSaving: false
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
        const u = (d && d.user) || {};
        this.setData({
          loading: false,
          profile: d,
          user: u,
          _avatarUrl: u.avatar ? BASE_URL + u.avatar : '',
          bioDraft: u.bio || ''
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  /* —— 头像（微信头像昵称能力） —— */
  onChooseAvatar(e) {
    if (this.data.avatarUploading) return;
    const filePath = (e && e.detail && e.detail.avatarUrl) || '';
    if (!filePath) return;
    this.setData({ avatarUploading: true });
    uploadAvatar(filePath)
      .then((u) => {
        this.setData({ avatarUploading: false });
        if (!u) return;
        const merged = Object.assign({}, getApp().globalData.user || {}, u);
        try {
          wx.setStorageSync('jp_user', merged);
        } catch (err) { /* 忽略 */ }
        getApp().globalData.user = merged;
        this.fetch();
        wx.showToast({ title: '头像已更新', icon: 'success' });
      })
      .catch(() => this.setData({ avatarUploading: false }));
  },

  /* —— 昵称（失焦保存） —— */
  onName(e) {
    const name = String(e.detail.value || '').trim();
    if (!name || name === this.data.user.name) return;
    put('/api/user/profile', { name }).then(() => {
      const merged = Object.assign({}, getApp().globalData.user || {}, { name });
      try {
        wx.setStorageSync('jp_user', merged);
      } catch (err) { /* 忽略 */ }
      getApp().globalData.user = merged;
      this.setData({ 'user.name': name });
      wx.showToast({ title: '昵称已保存', icon: 'success' });
    });
  },

  /* —— 服务介绍 —— */
  onBio(e) {
    this.setData({ bioDraft: e.detail.value });
  },
  saveBio() {
    if (this.data.bioSaving) return;
    this.setData({ bioSaving: true });
    put('/api/user/profile', { bio: this.data.bioDraft })
      .then(() => {
        this.setData({ 'profile.user.bio': this.data.bioDraft, bioSaving: false });
        wx.showToast({ title: '已保存', icon: 'success' });
      })
      .catch(() => this.setData({ bioSaving: false }));
  },

  /* —— 能力标签 —— */
  onTagDraft(e) {
    this.setData({ tagDraft: e.detail.value });
  },
  addTag() {
    const tag = String(this.data.tagDraft || '').trim();
    if (!tag) return;
    const tags = (this.data.profile.user.tags || []).slice();
    if (tags.includes(tag)) {
      this.setData({ tagDraft: '' });
      return;
    }
    if (tags.length >= 8) {
      wx.showToast({ title: '最多 8 个标签', icon: 'none' });
      return;
    }
    this.saveTags(tags.concat(tag), '标签已添加');
  },
  removeTag(e) {
    const idx = e.currentTarget.dataset.idx;
    const tags = (this.data.profile.user.tags || []).slice();
    tags.splice(idx, 1);
    this.saveTags(tags, '标签已移除');
  },
  saveTags(tags, tip) {
    if (this.data.tagSaving) return;
    this.setData({ tagSaving: true });
    put('/api/user/profile', { tags })
      .then(() => {
        this.setData({
          'profile.user.tags': tags,
          tagDraft: '',
          tagSaving: false
        });
        wx.showToast({ title: tip, icon: 'none' });
      })
      .catch(() => this.setData({ tagSaving: false }));
  },

  /* —— 浮动评分 → 优化页 —— */
  goOptimize() {
    wx.navigateTo({ url: '/pages/profile-optimize/profile-optimize' });
  },

  /* —— 子档案入口 —— */
  goDevices() {
    wx.navigateTo({ url: '/pages/profile-devices/profile-devices' });
  },
  goCredentials() {
    wx.navigateTo({ url: '/pages/profile-credentials/profile-credentials' });
  },
  goRegion() {
    wx.navigateTo({ url: '/pages/profile-region/profile-region' });
  },
  goPrefs() {
    wx.navigateTo({ url: '/pages/profile-prefs/profile-prefs' });
  },
  goWorkerApply() {
    wx.navigateTo({ url: '/pages/worker-apply/worker-apply' });
  },
  goRealName() {
    wx.navigateTo({ url: '/pages/real-name/real-name' });
  },
  stopnoop() {}
});
