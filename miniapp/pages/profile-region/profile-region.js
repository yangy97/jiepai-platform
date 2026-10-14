/**
 * pages/profile-region/profile-region.js
 * 服务范围/作业地区多选（图9，docs/changes/015）
 *  - 省市数据内置 constants/cities.js；手风琴省 → 城市 chips 多选
 *  - 当前值 GET /api/user/profile → region（顿号拼接）；保存 PUT /api/worker/region
 *  - 客户（未入驻）：只读提示 + 去入驻入口
 */
const { get, put } = require('../../utils/request');
const { provinces } = require('../../constants/cities');

Page({
  data: {
    loading: true,
    provinces: [],
    expanded: -1,       // 展开的省份下标
    selected: [],       // 已选城市名
    isWorker: false,
    saving: false
  },

  onShow() {
    this.fetch();
  },

  fetch() {
    this.setData({ loading: true });
    // 展开第一个省，减少一次点击
    if (this.data.expanded < 0) this.setData({ expanded: 0 });
    return get('/api/user/profile')
      .then((d) => {
        const region = (d && d.region) || '';
        this.setData({
          loading: false,
          provinces,
          isWorker: !!(d && d.is_worker),
          selected: region ? region.split('、').filter(Boolean) : []
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  toggleProv(e) {
    const idx = e.currentTarget.dataset.idx;
    this.setData({ expanded: this.data.expanded === idx ? -1 : idx });
  },

  toggleCity(e) {
    if (!this.data.isWorker) return;
    const city = e.currentTarget.dataset.city;
    const selected = this.data.selected.slice();
    const at = selected.indexOf(city);
    if (at >= 0) selected.splice(at, 1);
    else {
      if (selected.length >= 20) {
        wx.showToast({ title: '最多选择 20 个地区', icon: 'none' });
        return;
      }
      selected.push(city);
    }
    this.setData({ selected });
  },

  clearAll() {
    if (!this.data.isWorker) return;
    this.setData({ selected: [] });
  },

  save() {
    if (!this.data.isWorker) {
      wx.navigateTo({ url: '/pages/worker-apply/worker-apply' });
      return;
    }
    if (!this.data.selected.length) {
      wx.showToast({ title: '请至少选择一个地区', icon: 'none' });
      return;
    }
    if (this.data.saving) return;
    this.setData({ saving: true });
    put('/api/worker/region', { regions: this.data.selected })
      .then(() => {
        this.setData({ saving: false });
        wx.showToast({ title: '服务范围已保存', icon: 'success' });
        setTimeout(() => wx.navigateBack(), 600);
      })
      .catch(() => this.setData({ saving: false }));
  },

  goWorkerApply() {
    wx.navigateTo({ url: '/pages/worker-apply/worker-apply' });
  }
});
