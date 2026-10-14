/**
 * pages/profile-devices/profile-devices.js
 * 作业设备（图10，docs/changes/015）
 *  - GET /api/user/devices 列表；POST 新增（品牌、型号、最大载重kg、最大飞行距离km、备注）；DELETE 删除
 */
const { get, post, del } = require('../../utils/request');

Page({
  data: {
    loading: true,
    list: [],
    // 新增弹层
    showAdd: false,
    form: { brand: '', model: '', max_load: '', max_range: '', remark: '' },
    submitting: false
  },

  onShow() {
    this.fetch();
  },

  onPullDownRefresh() {
    this.fetch().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },

  fetch() {
    this.setData({ loading: true });
    return get('/api/user/devices')
      .then((d) => this.setData({ loading: false, list: (d && d.list) || [] }))
      .catch(() => this.setData({ loading: false }));
  },

  /* —— 新增 —— */
  openAdd() {
    this.setData({
      showAdd: true,
      form: { brand: '', model: '', max_load: '', max_range: '', remark: '' }
    });
  },
  closeAdd() {
    if (this.data.submitting) return;
    this.setData({ showAdd: false });
  },
  stopnoop() {},
  onField(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ['form.' + key]: e.detail.value });
  },
  submit() {
    const f = this.data.form;
    if (!String(f.brand).trim()) {
      wx.showToast({ title: '请填写设备品牌', icon: 'none' });
      return;
    }
    if (!String(f.model).trim()) {
      wx.showToast({ title: '请填写设备型号', icon: 'none' });
      return;
    }
    if (f.max_load && !/^\d+(\.\d+)?$/.test(String(f.max_load).trim())) {
      wx.showToast({ title: '最大载重需为数字', icon: 'none' });
      return;
    }
    if (f.max_range && !/^\d+(\.\d+)?$/.test(String(f.max_range).trim())) {
      wx.showToast({ title: '飞行距离需为数字', icon: 'none' });
      return;
    }
    if (this.data.submitting) return;
    this.setData({ submitting: true });
    post('/api/user/devices', f)
      .then(() => {
        this.setData({ submitting: false, showAdd: false });
        wx.showToast({ title: '已添加', icon: 'success' });
        this.fetch();
      })
      .catch(() => this.setData({ submitting: false }));
  },

  /* —— 删除 —— */
  remove(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除设备',
      content: '确定删除这台设备吗？',
      success: (r) => {
        if (!r.confirm) return;
        del('/api/user/devices/' + id).then(() => {
          wx.showToast({ title: '已删除', icon: 'none' });
          this.fetch();
        });
      }
    });
  },

  preview(e) {
    const src = e.currentTarget.dataset.src;
    if (src) wx.previewImage({ current: src, urls: [src] });
  }
});
