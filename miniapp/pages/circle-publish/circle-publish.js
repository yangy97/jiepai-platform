/**
 * pages/circle-publish/circle-publish.js
 * 圈子发布（docs/changes/010：发布 → 管理端审核 → 圈子展示）
 *  - 文案 ≤500 字；图片 ≤6 张 或 视频 ×1（二者互斥，与参考产品一致）
 *  - 媒体先经 POST /api/upload/media 上传拿 URL，再 POST /api/posts 落库（status=pending）
 *  - 地点：wx.chooseLocation；标签：预设快选 + 自定义（≤8 个）
 */
const { post, uploadMedia } = require('../../utils/request');

const MAX_CONTENT = 500;
const MAX_IMAGES = 6;
const MAX_TAGS = 8;
const PRESET_TAGS = ['家电清洗', '管道疏通', '保洁', '维修', '搬家', '安装', '防水补漏', '家具拆装'];

Page({
  data: {
    content: '',
    contentLen: 0,
    images: [],        // 临时路径数组（≤6）
    video: '',         // 视频临时路径（与 images 互斥）
    location: '',
    presetTags: PRESET_TAGS,
    tags: [],          // 已选标签
    customTag: '',
    uploading: false
  },

  /* —— 文案 —— */
  onContent(e) {
    const v = String(e.detail.value || '').slice(0, MAX_CONTENT);
    this.setData({ content: v, contentLen: v.length });
  },

  /* —— 图片（与视频互斥） —— */
  chooseImage() {
    if (this.data.video) {
      wx.showModal({
        title: '替换视频？',
        content: '圈子发布支持图片（≤6 张）或视频（1 个），选择图片将移除已选视频。',
        confirmText: '改为图片',
        success: (r) => {
          if (r.confirm) {
            this.setData({ video: '' });
            this._pickImage();
          }
        }
      });
      return;
    }
    this._pickImage();
  },
  _pickImage() {
    const remain = MAX_IMAGES - this.data.images.length;
    if (remain <= 0) return;
    wx.chooseImage({
      count: remain,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (r) => {
        this.setData({ images: this.data.images.concat(r.tempFilePaths).slice(0, MAX_IMAGES) });
      }
    });
  },
  removeImage(e) {
    const i = e.currentTarget.dataset.index;
    const images = this.data.images.slice();
    images.splice(i, 1);
    this.setData({ images });
  },

  /* —— 视频（与图片互斥） —— */
  chooseVideo() {
    if (this.data.images.length) {
      wx.showModal({
        title: '替换图片？',
        content: '圈子发布支持图片（≤6 张）或视频（1 个），选择视频将移除已选图片。',
        confirmText: '改为视频',
        success: (r) => {
          if (r.confirm) {
            this.setData({ images: [] });
            this._pickVideo();
          }
        }
      });
      return;
    }
    this._pickVideo();
  },
  _pickVideo() {
    wx.chooseVideo({
      sourceType: ['album', 'camera'],
      maxDuration: 60,
      compressed: true,
      success: (r) => {
        this.setData({ video: r.tempFilePath });
      }
    });
  },
  removeVideo() {
    this.setData({ video: '' });
  },

  /* —— 地点 —— */
  chooseLocation() {
    wx.chooseLocation({
      success: (r) => {
        const name = (r.name || r.address || '').trim();
        this.setData({ location: name.slice(0, 100) });
      },
      fail: () => {}
    });
  },

  /* —— 标签 —— */
  toggleTag(e) {
    const tag = e.currentTarget.dataset.tag;
    let tags = this.data.tags.slice();
    if (tags.indexOf(tag) >= 0) {
      tags = tags.filter((t) => t !== tag);
    } else {
      if (tags.length >= MAX_TAGS) {
        wx.showToast({ title: `标签最多 ${MAX_TAGS} 个`, icon: 'none' });
        return;
      }
      tags.push(tag);
    }
    this.setData({ tags });
  },
  onCustomTag(e) {
    this.setData({ customTag: String(e.detail.value || '').slice(0, 10) });
  },
  addCustomTag() {
    const tag = this.data.customTag.trim();
    if (!tag) return;
    if (this.data.tags.indexOf(tag) >= 0) {
      wx.showToast({ title: '标签已存在', icon: 'none' });
      return;
    }
    if (this.data.tags.length >= MAX_TAGS) {
      wx.showToast({ title: `标签最多 ${MAX_TAGS} 个`, icon: 'none' });
      return;
    }
    this.setData({ tags: this.data.tags.concat([tag]), customTag: '' });
  },

  /* —— 提交 —— */
  submit() {
    const { content, images, video, location, tags } = this.data;
    if (this.data.uploading) return;
    if (!content.trim()) {
      wx.showToast({ title: '请填写文案', icon: 'none' });
      return;
    }
    if (!images.length && !video) {
      wx.showToast({ title: '请上传图片或视频', icon: 'none' });
      return;
    }

    this.setData({ uploading: true });
    wx.showLoading({ title: '发布中…', mask: true });

    // 1) 媒体上传（图片逐张 / 视频单个）
    const uploads = video ? [video] : images;
    const uploadOne = (path) =>
      uploadMedia(path).then((d) => {
        if (!d || !d.url) throw new Error('上传失败');
        return d.url;
      });

    Promise.all(uploads.map(uploadOne))
      .then((urls) => {
        // 2) 提交发布（服务端落 pending 待审核）
        const body = {
          content: content.trim(),
          media_type: video ? 'video' : 'image',
          location,
          tags
        };
        if (video) {
          body.video = urls[0];
        } else {
          body.images = urls;
        }
        return post('/api/posts', body);
      })
      .then(() => {
        wx.hideLoading();
        this.setData({ uploading: false });
        wx.showToast({ title: '已提交审核', icon: 'success', duration: 1200 });
        setTimeout(() => wx.navigateBack(), 900);
      })
      .catch(() => {
        wx.hideLoading();
        this.setData({ uploading: false });
      });
  }
});
