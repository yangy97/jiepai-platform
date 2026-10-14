<template>
  <div class="page">
    <!-- 筛选区：状态 + 分类 + 新增 -->
    <div class="filter-bar">
      <ElRadioGroup v-model="query.status" @change="search">
        <ElRadioButton value="">全部</ElRadioButton>
        <ElRadioButton value="pending">待审核</ElRadioButton>
        <ElRadioButton value="approved">已生效</ElRadioButton>
        <ElRadioButton value="rejected">已驳回</ElRadioButton>
      </ElRadioGroup>
      <ElSelect
        v-model="query.category"
        placeholder="规则分类"
        clearable
        style="width: 150px"
        @change="search"
      >
        <ElOption v-for="c in CATEGORIES" :key="c.value" :label="c.label" :value="c.value" />
      </ElSelect>
      <ElButton type="primary" :icon="Plus" @click="openCreate">新增规则</ElButton>
    </div>

    <!-- 规则表格：撑满剩余高度，表体内部滚动 -->
    <div class="table-wrap">
      <ElTable v-loading="loading" :data="list" empty-text="暂无规则" style="width: 100%">
        <ElTableColumn label="标题" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="rule-title">{{ row.title }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="内容" min-width="300" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="sub-text">{{ row.content }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="分类" width="100" align="center">
          <template #default="{ row }">{{ row.category_text }}</template>
        </ElTableColumn>
        <ElTableColumn label="默认" width="70" align="center">
          <template #default="{ row }">
            <ElTag v-if="row.is_default" type="warning" size="small" effect="light">默认</ElTag>
            <span v-else class="sub-text">—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="90" align="center">
          <template #default="{ row }">
            <ElTag :type="statusTag(row.status)" size="small" effect="light">{{ statusText(row.status) }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="驳回原因" width="150" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.reject_reason" class="danger-text">{{ row.reject_reason }}</span>
            <span v-else class="sub-text">—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="更新时间" width="170">
          <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="240" fixed="right">
          <template #default="{ row }">
            <ElButton link type="primary" size="small" @click="openEdit(row as PlatformRule)">编辑</ElButton>
            <template v-if="row.status === 'pending'">
              <ElButton link type="success" size="small" @click="doApprove(row as PlatformRule)">通过</ElButton>
              <ElButton link type="danger" size="small" @click="openReject(row as PlatformRule)">驳回</ElButton>
            </template>
            <ElButton
              v-if="row.status === 'approved' && !row.is_default"
              link
              type="warning"
              size="small"
              @click="doSetDefault(row as PlatformRule)"
            >设为默认</ElButton>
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

    <!-- 新增 / 编辑弹窗 -->
    <ElDialog
      v-model="formVisible"
      :title="editingId ? '编辑规则（保存后需重新审核）' : '新增规则（提交后需管理员审核）'"
      width="640px"
      append-to-body
      destroy-on-close
    >
      <ElForm label-width="80px">
        <ElFormItem label="分类" required>
          <ElSelect v-model="form.category" style="width: 100%">
            <ElOption v-for="c in CATEGORIES" :key="c.value" :label="c.label" :value="c.value" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="标题" required>
          <ElInput v-model="form.title" maxlength="100" show-word-limit placeholder="规则标题" />
        </ElFormItem>
        <ElFormItem label="内容" required>
          <ElInput
            v-model="form.content"
            type="textarea"
            :rows="8"
            maxlength="2000"
            show-word-limit
            placeholder="规则正文，支持换行"
          />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="formVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="saveRule">{{ editingId ? '保存并送审' : '提交审核' }}</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
import { Plus } from '@element-plus/icons-vue'
import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElPagination,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus'
import { onMounted, reactive, ref } from 'vue'
import { auditRule, createRule, fetchRules, setDefaultRule, updateRule } from '@/api/modules/rules'
import type { PlatformRule } from '@/api/types'
import { formatTime } from '@/utils/format'

const CATEGORIES = [
  { value: 'general', label: '平台总则' },
  { value: 'publish', label: '发单规则' },
  { value: 'accept', label: '接单规则' },
  { value: 'reward', label: '赏罚规则' },
]

const loading = ref(false)
const list = ref<PlatformRule[]>([])
const total = ref(0)
const query = reactive({
  status: '' as '' | 'pending' | 'approved' | 'rejected',
  category: '',
  page: 1,
  page_size: 10,
})

async function load() {
  loading.value = true
  try {
    const res = await fetchRules({
      status: query.status || undefined,
      category: query.category || undefined,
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
function statusText(s: string) {
  return s === 'pending' ? '待审核' : s === 'approved' ? '已生效' : '已驳回'
}
function statusTag(s: string) {
  return s === 'pending' ? 'warning' : s === 'approved' ? 'success' : 'danger'
}

/* ---------- 新增 / 编辑 ---------- */
const formVisible = ref(false)
const saving = ref(false)
const editingId = ref(0)
const form = reactive({ category: 'general', title: '', content: '' })

function openCreate() {
  editingId.value = 0
  form.category = 'general'
  form.title = ''
  form.content = ''
  formVisible.value = true
}

function openEdit(row: PlatformRule) {
  editingId.value = row.id
  form.category = row.category
  form.title = row.title
  form.content = row.content
  formVisible.value = true
}

async function saveRule() {
  if (!form.title.trim()) {
    ElMessage.warning('请填写规则标题')
    return
  }
  if (!form.content.trim()) {
    ElMessage.warning('请填写规则内容')
    return
  }
  saving.value = true
  try {
    const payload = { category: form.category, title: form.title.trim(), content: form.content.trim() }
    if (editingId.value) {
      await updateRule(editingId.value, payload)
      ElMessage.success('已保存，规则重新进入待审核状态')
    } else {
      await createRule(payload)
      ElMessage.success('已提交，等待管理员审核')
    }
    formVisible.value = false
    load()
  } catch {
    // 错误已由 http 拦截器提示
  } finally {
    saving.value = false
  }
}

/* ---------- 审核 ---------- */
async function doApprove(row: PlatformRule) {
  try {
    await ElMessageBox.confirm(`确认通过规则「${row.title}」？通过后将在小程序展示`, '通过审核', {
      confirmButtonText: '通过',
      cancelButtonText: '取消',
      type: 'success',
    })
  } catch {
    return
  }
  try {
    await auditRule(row.id, { action: 'approve' })
    ElMessage.success('已通过，小程序规则中心即时可见')
    load()
  } catch {
    // 错误已由 http 拦截器提示
  }
}

function openReject(row: PlatformRule) {
  ElMessageBox.prompt('请填写驳回原因', '驳回规则', {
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
        await auditRule(row.id, { action: 'reject', reason: String(value).trim() })
        ElMessage.success('已驳回')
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

/* ---------- 设为默认 ---------- */
async function doSetDefault(row: PlatformRule) {
  try {
    await ElMessageBox.confirm(`将「${row.title}」设为默认规则？原默认规则会自动取消`, '设为默认', {
      confirmButtonText: '设为默认',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    await setDefaultRule(row.id)
    ElMessage.success('已设为默认规则')
    load()
  } catch {
    // 错误已由 http 拦截器提示
  }
}

onMounted(load)
</script>

<style scoped>
.rule-title {
  font-weight: 600;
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
