/**
 * pages/profile-prefs/profile-prefs.js
 * 需求偏好（图5「需求偏好」子页，docs/changes/015 + 012）
 *  - 类目来自 GET /api/categories（含 group：home/drone 两组）
 *  - 当前值 GET /api/user/profile → pref_categories（id 数组）
 *  - 保存 PUT /api/worker/prefs（最多 10 个；未入驻只读 + 去入驻）
 */
const { get, put } = require('../../utils/request');

Page({
  data: {
    loading: true,
    groups: [],      // [{key,name,list:[{id,name,icon,group}]}]
    selected: [],    // 类目 id 数组
    isWorker: false,
    saving: false
  },

  onShow() {
    this.fetch();
  },

  fetch() {
    this.setData({ loading: true });
    return Promise.all([
      get('/api/categories'),
      get('/api/user/profile')
    ])
      .then(([cats, profile]) => {
        const list = ((cats && cats.list) || []).map((c) =>
          Object.assign({}, c, { on: false })
        );
        const selected = (profile && profile.pref_categories) || [];
        list.forEach((c) => { c.on = selected.indexOf(c.id) > -1; });
        const groups = [
          { key: 'home', name: '家政服务', list: list.filter((c) => (c.group || 'home') === 'home') },
          { key: 'drone', name: '无人机作业', list: list.filter((c) => c.group === 'drone') }
        ];
        this.setData({
          loading: false,
          groups,
          selected,
          isWorker: !!(profile && profile.is_worker)
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  toggle(e) {
    if (!this.data.isWorker) return;
    const id = e.currentTarget.dataset.id;
    const selected = this.data.selected.slice();
    const at = selected.indexOf(id);
    if (at >= 0) selected.splice(at, 1);
    else {
      if (selected.length >= 10) {
        wx.showToast({ title: '最多关注 10 个类型', icon: 'none' });
        return;
      }
      selected.push(id);
    }
    const groups = this.data.groups.map((g) => ({
      key: g.key,
      name: g.name,
      list: g.list.map((c) => Object.assign({}, c, { on: selected.indexOf(c.id) > -1 }))
    }));
    this.setData({ selected, groups });
  },

  save() {
    if (!this.data.isWorker) {
      wx.navigateTo({ url: '/pages/worker-apply/worker-apply' });
      return;
    }
    if (!this.data.selected.length) {
      wx.showToast({ title: '请至少关注一个类型', icon: 'none' });
      return;
    }
    if (this.data.saving) return;
    this.setData({ saving: true });
    put('/api/worker/prefs', { category_ids: this.data.selected })
      .then(() => {
        this.setData({ saving: false });
        wx.showToast({ title: '偏好已保存', icon: 'success' });
        setTimeout(() => wx.navigateBack(), 600);
      })
      .catch(() => this.setData({ saving: false }));
  },

  goWorkerApply() {
    wx.navigateTo({ url: '/pages/worker-apply/worker-apply' });
  }
});
