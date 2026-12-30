/**
 * 圈子详情：公开浏览，富文本展示作业文案。
 */
const { get, post } = require('../../utils/request');
const { avatarFull, mediaFull, formatTime } = require('../../utils/format');

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

Page({
  data: {
    loading: true,
    loadError: false,
    post: null,
    images: [],
    previewImages: [],
    mediaUrl: '',
    authorAvatar: '',
    authorName: '接派用户',
    authorFirst: '接',
    timeText: '',
    richHtml: '',
    liking: false
  },

  onLoad(options) {
    this.postId = Number(options && options.id) || 0;
    if (!this.postId) {
      this.setData({ loading: false, loadError: true });
      return;
    }
    this.fetch();
  },

  fetch() {
    this.setData({ loading: true, loadError: false });
    return get('/api/posts/' + this.postId)
      .then((d) => {
        const item = (d && d.post) || null;
        if (!item) {
          this.setData({ loading: false, loadError: true });
          return;
        }
        const author = item.author || {};
        this.setData({
          loading: false,
          post: item,
          images: (item.images || []).map(mediaFull),
          previewImages: (item.images || []).map(avatarFull),
          mediaUrl: item.media_type === 'video' ? mediaFull(item.video) : '',
          authorAvatar: avatarFull(author.avatar),
          authorName: author.name || '接派用户',
          authorFirst: (author.name || '接').charAt(0),
          timeText: formatTime(item.created_at),
          richHtml: this.buildRichHtml(item)
        });
      })
      .catch(() => this.setData({ loading: false, loadError: true }));
  },

  buildRichHtml(item) {
    const paragraphs = String(item.content || '')
      .split(/\n+/)
      .map((text) => text.trim())
      .filter(Boolean);
    const title = item.location ? item.location + ' · 作业实拍' : '工人圈 · 作业实拍';
    const body = paragraphs.length
      ? paragraphs.map((text) => `<p style="margin:18rpx 0;font-size:29rpx;line-height:1.85;color:#3d4455;">${escapeHtml(text)}</p>`).join('')
      : '<p style="margin:18rpx 0;color:#8a90a0;">作者暂未填写详细说明。</p>';
    const tags = (item.tags || []).map((tag) =>
      `<span style="display:inline-block;margin:0 12rpx 12rpx 0;padding:6rpx 16rpx;border-radius:999rpx;background:#eef4ff;color:#2f6fed;font-size:23rpx;">#${escapeHtml(tag)}</span>`
    ).join('');
    return `<h2 style="margin:8rpx 0 20rpx;font-size:38rpx;line-height:1.4;color:#1f2430;">${escapeHtml(title)}</h2>${body}<div style="margin-top:24rpx;">${tags}</div>`;
  },

  preview(e) {
    const index = Number(e.currentTarget.dataset.index) || 0;
    if (this.data.previewImages.length) {
      wx.previewImage({
        current: this.data.previewImages[index] || this.data.previewImages[0],
        urls: this.data.previewImages
      });
    }
  },

  like() {
    if (!this.data.post || this.data.liking) return;
    this.setData({ liking: true });
    post('/api/posts/' + this.data.post.id + '/like', {})
      .then((d) => {
        const item = Object.assign({}, this.data.post, {
          liked: !!(d && d.liked),
          likes_count: (d && d.likes_count) || 0
        });
        this.setData({ post: item, liking: false });
      })
      .catch(() => this.setData({ liking: false }));
  }
});
