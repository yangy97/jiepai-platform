<template>
  <div class="page">
    <!-- 筛选区：状态 + 文案关键词 -->
    <div class="filter-bar">
      <ElRadioGroup v-model="query.status" @change="search">
        <ElRadioButton value="">全部</ElRadioButton>
        <ElRadioButton value="pending">待审核</ElRadioButton>
        <ElRadioButton value="approved">已通过</ElRadioButton>
        <ElRadioButton value="rejected">已驳回</ElRadioButton>
      </ElRadioGroup>
      <ElInput
        v-model="query.keyword"
        placeholder="文案关键词，回车查询"
        clearable
        style="width: 220px"
        :prefix-icon="Search"
        @keyup.enter="search"
        @clear="search"
      />
      <ElButton type="primary" :icon="Search" @click="search">查询</ElButton>
    </div>

    <!-- 帖子表格：撑满剩余高度，表体内部滚动 -->
    <div class="table-wrap">
      <ElTable v-loading="loading" :data="list" empty-text="暂无内容" style="width: 100%">
        <ElTableColumn label="内容" min-width="260">
          <template #default="{ row }">
            <div class="post-cell">
              <ElImage
                v-if="coverOf(row as Post)"
                :src="coverOf(row as Post)"
                :preview-src-list="previewOf(row as Post)"
                :preview-teleported="true"
                fit="cover"
                class="post-cover"
              />
              <div v-else class="post-cover post-cover--video" @click="openVideo(row as Post)">▶</div>
              <div class="post-content">
                <div class="post-text">{{ row.content }}</div>
                <div class="sub-text">
                  <span v-for="t in (row as Post).tags" :key="t" class="post-tag">#{{ t }}</span>
                  <span v-if="(row as Post).location">📍 {{ (row as Post).location }}</span>
                </div>
              </div>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="作者" width="140">
          <template #default="{ row }">
            <div>{{ row.author?.name || '用户' + row.user_id }}</div>
            <div class="sub-text">{{ row.author?.phone || '' }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="90" align="center">
          <template #default="{ row }">
            <ElTag :type="statusTag(row as Post)" size="small" effect="light">{{ statusText(row as Post) }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="驳回原因" width="150" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="(row as Post).reject_reason" class="danger-text">{{ row.reject_reason }}</span>
            <span v-else class="sub-text">—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="点赞" width="70" align="center">
          <template #default="{ row }">{{ row.likes_count }}</template>
        </ElTableColumn>
        <ElTableColumn label="发布时间" width="170">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <template v-if="row.status === 'pending'">
              <ElButton link type="success" size="small" @click="doApprove(row as Post)">通过</ElButton>
              <ElButton link type="danger" size="small" @click="openReject(row as Post)">驳回</ElButton>
            </template>
            <span v-else class="sub-text">已处理</span>
          </template>
        </ElTableColumn>
      </ElTable>
    </div>

    <!-- 分页 -->
    <div class="pagination-wrap">
      <ElPagination
        v-model:current-page="query.page"
        v-model:page-size="query.page_size"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        @size-change="load"
        @current-change="load"
      />
    </div>

    <!-- 视频预览弹窗 -->
    <ElDialog v-model="videoVisible" title="视频预览" width="640px" append-to-body destroy-on-close>
      <video v-if="videoVisible" :src="videoUrl" controls autoplay style="width: 100%; max-height: 420px" />
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
import { Search } from '@element-plus/icons-vue'
import {
  ElButton,
  ElDialog,
  ElImage,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElPagination,
  ElRadioButton,
  ElRadioGroup,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus'
import { onMounted, reactive, ref } from 'vue'
import { auditPost, fetchPosts } from '@/api/modules/posts'
import type { Post } from '@/api/types'
import { formatTime } from '@/utils/format'

const loading = ref(false)
const list = ref<Post[]>([])
const total = ref(0)
const query = reactive({
  status: '' as '' | 'pending' | 'approved' | 'rejected',
  keyword: '',
  page: 1,
  page_size: 10,
})

async function load() {
  loading.value = true
  try {
    const res = await fetchPosts({
      status: query.status || undefined,
      keyword: query.keyword || undefined,
      page: query.page,
      page_size: query.page_size,
    })
    list.value = res.list ?? []
    total.value = res.total ?? 0
  } finally {
    loading.value = false
  }
}

function search() {
  query.page = 1
  load()
}

/* ---------- 展示辅助 ---------- */
function coverOf(row: Post) {
  if (row.media_type === 'video') return ''
  return row.images?.[0] || ''
}
function previewOf(row: Post) {
  return row.media_type === 'image' ? row.images || [] : []
}
function statusText(row: Post) {
  return row.status === 'pending' ? '待审核' : row.status === 'approved' ? '已通过' : '已驳回'
}
function statusTag(row: Post) {
  return row.status === 'pending' ? 'warning' : row.status === 'approved' ? 'success' : 'danger'
}

/* ---------- 视频预览 ---------- */
const videoVisible = ref(false)
const videoUrl = ref('')

function openVideo(row: Post) {
  videoUrl.value = row.video
  videoVisible.value = true
}

/* ---------- 审核 ---------- */
async function doApprove(row: Post) {
  try {
    await ElMessageBox.confirm(`确认通过用户「${row.author?.name || row.user_id}」的这条内容？`, '通过审核', {
      confirmButtonText: '通过',
      cancelButtonText: '取消',
      type: 'success',
    })
  } catch {
    return
  }
  try {
    await auditPost(row.id, { action: 'approve' })
    ElMessage.success('已通过，内容将在圈子展示')
    load()
  } catch {
    // 错误已由 http 拦截器提示
  }
}

function openReject(row: Post) {
  ElMessageBox.prompt('请填写驳回原因（将通知作者）', '驳回内容', {
    confirmButtonText: '驳回',
    cancelButtonText: '取消',
    type: 'warning',
    inputValidator: (v: string) => {
      if (!v || !v.trim()) return '驳回需填写原因'
      if (v.trim().length > 200) return '原因不能超过 200 字'
      return true
    },
  }).then(
    async ({ value }) => {
      try {
        await auditPost(row.id, { action: 'reject', reason: String(value).trim() })
        ElMessage.success('已驳回，已通知作者')
        load()
      } catch {
        // 错误已由 http 拦截器提示
      }
    },
    () => {
      // 用户放弃
    },
  )
}

onMounted(load)
</script>

<style scoped>
.post-cell {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.post-cover {
  width: 56px;
  height: 56px;
  border-radius: 6px;
  flex-shrink: 0;
  background: #f5f7fa;
}
.post-cover--video {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  background: #1f2430;
  font-size: 18px;
  cursor: pointer;
}
.post-content {
  min-width: 0;
}
.post-text {
  font-size: 13px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  word-break: break-all;
}
.post-tag {
  color: #e6a23c;
  margin-right: 6px;
  font-size: 12px;
}
.sub-text {
  color: #909399;
  font-size: 12px;
}
.danger-text {
  color: #f56c6c;
  font-size: 12px;
}
</style>
