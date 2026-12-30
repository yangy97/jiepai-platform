/**
 * pages/rules/rules.js
 * 平台规则中心（docs/changes/013）
 *  - GET /api/rules（仅已生效；默认规则置顶带「默认」标）
 *  - 分类 tab：平台总则 / 发单规则 / 接单规则 / 赏罚规则
 */
const { get } = require('../../utils/request');

const CATS = [
  { key: '', name: '全部', short: '全' },
  { key: 'general', name: '平台总则', short: '总' },
  { key: 'publish', name: '发单规则', short: '发' },
  { key: 'accept', name: '接单规则', short: '接' },
  { key: 'reward', name: '赏罚规则', short: '赏' }
];

Page({
  data: {
    cats: CATS,
    cat: '',
    catName: '全部规则',
    loading: true,
    rules: [],      // 当前分类过滤后
    all: [],        // 全量
    expanded: {}    // id -> true 展开内容
  },

  onLoad() {
    this.fetch();
  },

  onPullDownRefresh() {
    this.fetch().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },

  fetch() {
    this.setData({ loading: true });
    return get('/api/rules')
      .then((d) => {
        const all = (d && d.list) || [];
        this.setData({ loading: false, all });
        this.applyCat();
      })
      .catch(() => this.setData({ loading: false }));
  },

  switchCat(e) {
    this.setData({ cat: e.currentTarget.dataset.key || '' });
    this.applyCat();
  },

  applyCat() {
    const { all, cat } = this.data;
    const rules = cat ? all.filter((r) => r.category === cat) : all;
    const current = CATS.find((item) => item.key === cat);
    const expanded = Object.assign({}, this.data.expanded);
    if (rules.length && !rules.some((item) => expanded[item.id])) expanded[rules[0].id] = true;
    this.setData({ rules, catName: current ? current.name : '全部规则', expanded });
  },

  toggle(e) {
    const id = e.currentTarget.dataset.id;
    const expanded = Object.assign({}, this.data.expanded);
    expanded[id] = !expanded[id];
    this.setData({ expanded });
  }
});
