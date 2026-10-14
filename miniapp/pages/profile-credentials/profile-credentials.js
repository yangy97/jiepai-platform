/**
 * pages/profile-credentials/profile-credentials.js
 * 服务资质（图7，docs/changes/015）
 *  - GET /api/user/credentials 列表；POST 新增（类型、证书照片、名称编号）；DELETE 删除
 *  - 照片：chooseImage → POST /api/upload/media → image URL
 */
const { get, post, del, uploadMedia } = require('../../utils/request');

const CRED_TYPES = ['CAAC', 'UTC', '运营合格证', '营业执照', '其他'];

Page({
  data: {
    loading: true,
    list: [],
    types: CRED_TYPES,
    // 新增弹层
    showAdd: false,
    ctype: '',
    title: '',
    image: '',
    uploading: false,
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
    return get('/api/user/credentials')
      .then((d) => this.setData({ loading: false, list: (d && d.list) || [] }))
      .catch(() => this.setData({ loading: false }));
  },

  /* —— 新增 —— */
  openAdd() {
    this.setData({ showAdd: true, ctype: '', title: '', image: '' });
  },
  closeAdd() {
    if (this.data.submitting || this.data.uploading) return;
    this.setData({ showAdd: false });
  },
  stopnoop() {},
  pickType(e) {
    this.setData({ ctype: e.currentTarget.dataset.type });
  },
  onTitle(e) {
    this.setData({ title: e.detail.value });
  },
  chooseImage() {
    if (this.data.uploading) return;
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const path = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath;
        if (!path) return;
        this.setData({ uploading: true });
        uploadMedia(path)
          .then((url) => this.setData({ uploading: false, image: url || '' }))
          .catch(() => this.setData({ uploading: false }));
      }
    });
  },
  submit() {
    const { ctype, title, image } = this.data;
    if (!ctype) {
      wx.showToast({ title: '请选择资质类型', icon: 'none' });
      return;
    }
    if (!image) {
      wx.showToast({ title: '请上传证书照片', icon: 'none' });
      return;
    }
    if (this.data.submitting) return;
    this.setData({ submitting: true });
    post('/api/user/credentials', { ctype, title, image })
      .then(() => {
        this.setData({ submitting: false, showAdd: false });
        wx.showToast({ title: '已添加', icon: 'success' });
        this.fetch();
      })
      .catch(() => this.setData({ submitting: false }));
  },

  /* —— 删除 / 预览 —— */
  remove(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除资质',
      content: '确定删除这个资质吗？',
      success: (r) => {
        if (!r.confirm) return;
        del('/api/user/credentials/' + id).then(() => {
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
