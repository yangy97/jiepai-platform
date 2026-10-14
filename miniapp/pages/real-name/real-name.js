/**
 * pages/real-name/real-name.js
 * 实名认证（docs/changes/015）
 *  - GET /api/user/profile → 实名状态（none/pending/approved/rejected + 驳回原因）
 *  - POST /api/user/real-name 提交（前端 18 位身份证正则，服务端同校验）→ pending 待管理端审核
 */
const { get, post } = require('../../utils/request');

Page({
  data: {
    loading: true,
    status: 'none',       // none | pending | approved | rejected
    realName: '',
    idCard: '',
    reason: '',
    formName: '',
    formIdCard: '',
    submitting: false
  },

  onLoad() {
    this.fetch();
  },

  fetch() {
    this.setData({ loading: true });
    return get('/api/user/profile')
      .then((d) => {
        const u = (d && d.user) || {};
        this.setData({
          loading: false,
          status: u.real_name_status || 'none',
          realName: u.real_name || '',
          reason: u.real_name_reason || ''
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  onName(e) {
    this.setData({ formName: e.detail.value });
  },
  onIdCard(e) {
    this.setData({ formIdCard: e.detail.value.trim().toUpperCase() });
  },

  submit() {
    const name = String(this.data.formName || '').trim();
    const idCard = String(this.data.formIdCard || '').trim().toUpperCase();
    if (name.length < 2 || name.length > 15) {
      wx.showToast({ title: '请输入 2-15 位姓名', icon: 'none' });
      return;
    }
    if (!/^\d{17}[\dX]$/.test(idCard)) {
      wx.showToast({ title: '身份证号格式不正确', icon: 'none' });
      return;
    }
    if (this.data.submitting) return;
    this.setData({ submitting: true });
    post('/api/user/real-name', { real_name: name, id_card: idCard })
      .then(() => {
        this.setData({ submitting: false, status: 'pending', realName: name });
        wx.showToast({ title: '已提交，等待审核', icon: 'success' });
      })
      .catch(() => this.setData({ submitting: false }));
  },

  reSubmit() {
    this.setData({ status: 'none', reason: '' });
  }
});
