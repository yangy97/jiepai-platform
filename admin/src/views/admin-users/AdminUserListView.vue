<template>
  <div class="admin-users">
    <div class="page-head">
      <div>
        <h2>管理员权限</h2>
        <p>维护普通管理员账号，并控制其可见页面。</p>
      </div>
      <ElButton type="primary" :icon="Plus" @click="openCreate">新增普通管理员</ElButton>
    </div>

    <ElCard shadow="never">
      <ElTable :data="list" v-loading="loading" empty-text="暂无普通管理员">
        <ElTableColumn label="账号" min-width="180">
          <template #default="{ row }">
            <div class="account-name">{{ row.name }}</div>
            <div class="account-phone">{{ row.phone }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElTag :type="row.status === 1 ? 'success' : 'info'" effect="plain">
              {{ row.status === 1 ? '正常' : '已停用' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="可见页面" min-width="360">
          <template #default="{ row }">
            <div class="page-tags">
              <ElTag v-for="key in row.admin_pages" :key="key" size="small" effect="plain">
                {{ pageLabel(key) }}
              </ElTag>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="创建时间" width="180">
          <template #default="{ row }">{{ row.created_at || '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <ElButton link type="primary" @click="openEdit(row)">编辑 / 权限</ElButton>
            <ElButton link :type="row.status === 1 ? 'danger' : 'success'" @click="toggleStatus(row)">
              {{ row.status === 1 ? '停用' : '启用' }}
            </ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </ElCard>

    <ElDialog v-model="dialogVisible" :title="editingId ? '编辑管理员与页面权限' : '新增普通管理员'" width="620px" destroy-on-close>
      <ElForm ref="formRef" :model="form" :rules="rules" label-width="110px">
        <ElFormItem label="手机号" prop="phone">
          <ElInput v-model="form.phone" :disabled="!!editingId" maxlength="11" placeholder="11 位手机号" />
        </ElFormItem>
        <ElFormItem label="账号名称" prop="name">
          <ElInput v-model="form.name" maxlength="50" placeholder="如：运营 · 小李" />
        </ElFormItem>
        <ElFormItem label="登录密码" :prop="editingId ? undefined : 'password'">
          <ElInput v-model="form.password" type="password" show-password maxlength="32" :placeholder="editingId ? '留空则不修改密码' : '6-32 位密码'" />
        </ElFormItem>
        <ElFormItem label="账号状态">
          <ElSwitch v-model="form.status" :active-value="1" :inactive-value="0" active-text="正常" inactive-text="停用" />
        </ElFormItem>
        <ElFormItem label="可见页面" prop="admin_pages">
          <ElCheckboxGroup v-model="form.admin_pages" class="page-checks">
            <ElCheckbox v-for="item in pageOptions" :key="item.key" :value="item.key" border>
              {{ item.label }}
            </ElCheckbox>
          </ElCheckboxGroup>
          <div class="form-tip">至少选择一个页面；超级管理员始终拥有全部权限。</div>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="dialogVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="save">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
import { Plus } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { computed, onMounted, reactive, ref } from 'vue'
import {
  createAdminUser,
  fetchAdminUsers,
  updateAdminUser,
  updateAdminUserPages,
  type AdminUserPayload,
} from '@/api/modules/admin-user'
import type { AdminUser } from '@/api/types'
import { ADMIN_PAGE_OPTIONS } from '@/constants/permissions'

const list = ref<AdminUser[]>([])
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()
const pageOptions = ADMIN_PAGE_OPTIONS
const pageLabelMap = computed(() => Object.fromEntries(ADMIN_PAGE_OPTIONS.map((item) => [item.key, item.label])))

const form = reactive<AdminUserPayload>({
  phone: '',
  name: '',
  password: '',
  status: 1,
  admin_pages: ['dashboard', 'orders', 'workers', 'customers', 'posts'],
})

const rules: FormRules = {
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1\d{10}$/, message: '手机号格式不正确', trigger: 'blur' },
  ],
  name: [{ required: true, message: '请输入账号名称', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, max: 32, message: '密码长度需为 6-32 位', trigger: 'blur' },
  ],
  admin_pages: [{ required: true, type: 'array', min: 1, message: '请至少选择一个页面', trigger: 'change' }],
}

function pageLabel(key: string) {
  return pageLabelMap.value[key] || key
}

async function load() {
  loading.value = true
  try {
    const data = await fetchAdminUsers()
    list.value = data.list || []
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = null
  Object.assign(form, {
    phone: '',
    name: '',
    password: '',
    status: 1,
    admin_pages: ['dashboard', 'orders', 'workers', 'customers', 'posts'],
  })
  dialogVisible.value = true
}

function openEdit(row: any) {
  const admin = row as AdminUser
  editingId.value = row.id
  Object.assign(form, {
    phone: admin.phone,
    name: admin.name,
    password: '',
    status: admin.status,
    admin_pages: [...admin.admin_pages],
  })
  dialogVisible.value = true
}

async function save() {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid || saving.value) return
  saving.value = true
  try {
    if (editingId.value) {
      await updateAdminUser(editingId.value, {
        name: form.name,
        status: form.status,
        password: form.password || undefined,
      })
      await updateAdminUserPages(editingId.value, form.admin_pages)
    } else {
      await createAdminUser({ ...form, password: form.password || '' })
    }
    ElMessage.success('已保存')
    dialogVisible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function toggleStatus(row: any) {
  const admin = row as AdminUser
  const nextStatus = admin.status === 1 ? 0 : 1
  try {
    await ElMessageBox.confirm(`确定${nextStatus === 1 ? '启用' : '停用'}管理员「${admin.name}」吗？`, '账号状态', { type: 'warning' })
    await updateAdminUser(admin.id, { status: nextStatus })
    ElMessage.success('已更新')
    await load()
  } catch {
    // 用户取消或接口失败均由拦截器处理
  }
}

onMounted(load)
</script>

<style scoped>
.admin-users { padding: 8px; }
.page-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.page-head h2 { margin: 0; font-size: 22px; }
.page-head p { margin: 6px 0 0; color: #909399; font-size: 13px; }
.account-name { font-weight: 600; color: #303133; }
.account-phone { margin-top: 3px; color: #909399; font-size: 12px; }
.page-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.page-checks { display: flex; flex-wrap: wrap; gap: 8px; }
.page-checks :deep(.el-checkbox) { margin-right: 0; }
.form-tip { margin-top: 8px; color: #909399; font-size: 12px; }
</style>
