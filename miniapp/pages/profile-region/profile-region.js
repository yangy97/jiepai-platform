/**
 * pages/profile-region/profile-region.js
 * 服务范围/作业地区多选（图9，docs/changes/015）
 *  - 省市数据内置 constants/cities.js；左侧省份 Tab + 右侧城市多选（最多 5 个）
 *  - 当前值 GET /api/user/profile → region（顿号拼接）；保存 PUT /api/worker/region
 *  - 客户（未入驻）：只读提示 + 去入驻入口
 */
const { get, put } = require('../../utils/request');
const { provinces } = require('../../constants/cities');
const MAX_REGIONS = 5;

Page({
  data: {
    loading: true,
    provinces: [],
    activeIndex: 0,
    activeProvince: { name: '', cities: [], _allSelected: false },
    selected: [],       // 已选城市名
    maxRegions: MAX_REGIONS,
    isWorker: false,
    saving: false
  },

  onShow() {
    this.fetch();
  },

  fetch() {
    this.setData({ loading: true });
    return get('/api/user/profile')
      .then((d) => {
        const region = (d && d.region) || '';
        const selected = region ? region.split('、').filter(Boolean).slice(0, MAX_REGIONS) : [];
        const active = provinces[0];
        this.setData({
          loading: false,
          provinces,
          isWorker: !!(d && d.is_worker),
          selected,
          activeIndex: 0,
          activeProvince: Object.assign({}, active, {
            _allSelected: active.cities.every((city) => selected.indexOf(city) > -1)
          })
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  toggleProv(e) {
    const idx = e.currentTarget.dataset.idx;
    const active = this.data.provinces[idx];
    if (!active) return;
    this.setData({
      activeIndex: idx,
      activeProvince: Object.assign({}, active, {
        _allSelected: active.cities.every((city) => this.data.selected.indexOf(city) > -1)
      })
    });
  },

  toggleCity(e) {
    if (!this.data.isWorker) return;
    const city = e.currentTarget.dataset.city;
    const selected = this.data.selected.slice();
    const at = selected.indexOf(city);
    if (at >= 0) selected.splice(at, 1);
    else {
      if (selected.length >= MAX_REGIONS) {
        wx.showToast({ title: `最多选择 ${MAX_REGIONS} 个地区`, icon: 'none' });
        return;
      }
      selected.push(city);
    }
    this.setData({ selected });
    this.syncActiveProvince();
  },

  syncActiveProvince() {
    const active = this.data.provinces[this.data.activeIndex];
    if (!active) return;
    this.setData({
      activeProvince: Object.assign({}, active, {
        _allSelected: active.cities.every((city) => this.data.selected.indexOf(city) > -1)
      })
    });
  },

  removeRegion(e) {
    if (!this.data.isWorker) return;
    const city = e.currentTarget.dataset.city;
    this.setData({ selected: this.data.selected.filter((item) => item !== city) });
    this.syncActiveProvince();
  },

  selectAll() {
    if (!this.data.isWorker) return;
    const cities = this.data.activeProvince.cities || [];
    const selected = this.data.selected.slice();
    const allSelected = cities.every((city) => selected.indexOf(city) > -1);
    if (allSelected) {
      this.setData({ selected: selected.filter((city) => cities.indexOf(city) === -1) });
    } else {
      cities.forEach((city) => { if (selected.indexOf(city) === -1) selected.push(city); });
      if (selected.length > MAX_REGIONS) {
        wx.showToast({ title: `最多选择 ${MAX_REGIONS} 个地区`, icon: 'none' });
        return;
      }
      this.setData({ selected });
    }
    this.syncActiveProvince();
  },

  clearAll() {
    if (!this.data.isWorker) return;
    this.setData({ selected: [] });
    this.syncActiveProvince();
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
