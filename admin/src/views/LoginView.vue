<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-logo">
        <span class="badge">接</span>
        <h2>接派 · 上门服务运营平台</h2>
        <p>Order Dispatch & Operations Console</p>
      </div>

      <ElForm ref="formRef" :model="form" :rules="rules" size="large" @keyup.enter="handleSubmit">
        <ElFormItem prop="phone">
          <ElInput v-model="form.phone" placeholder="手机号" :prefix-icon="Iphone" maxlength="11" />
        </ElFormItem>
        <ElFormItem prop="password">
          <ElInput
            v-model="form.password"
            type="password"
            placeholder="密码"
            :prefix-icon="Lock"
            show-password
          />
        </ElFormItem>
        <ElFormItem>
          <ElButton type="primary" class="login-btn" :loading="loading" @click="handleSubmit">
            登 录
          </ElButton>
        </ElFormItem>
      </ElForm>

      <div class="login-tip">
        <span>超级管理员：13900000000 / admin123</span>
        <span>普通管理员：13900000010 / admin123</span>
        <span>受限体验管理员：13900000011 / admin123</span>
        <div class="login-demo-actions">
          <ElButton link type="primary" size="small" @click="fillDemo('super_admin')">填充超级管理员</ElButton>
          <ElButton link type="primary" size="small" @click="fillDemo('admin')">填充普通管理员</ElButton>
          <ElButton link type="primary" size="small" @click="fillDemo('limited')">填充受限体验</ElButton>
        </div>
        <span>客户 / 师傅账号请在小程序端登录体验</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Lock, Iphone } from '@element-plus/icons-vue'
import { ElButton, ElForm, ElFormItem, ElInput, ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  phone: '',
  password: '',
})

const rules: FormRules = {
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1\d{10}$/, message: '手机号格式不正确（11 位数字）', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { pattern: /^.{6,32}$/, message: '密码长度 6-32 位', trigger: 'blur' },
  ],
}

/** 一键填充演示账号 */
function fillDemo(role: 'super_admin' | 'admin' | 'limited') {
  form.phone = role === 'super_admin' ? '13900000000' : role === 'limited' ? '13900000011' : '13900000010'
  form.password = 'admin123'
}

/** 登录 */
async function handleSubmit() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    loading.value = true
    try {
      await userStore.login(form.phone, form.password)
      // 仅允许运营角色进入管理端
      if (userStore.user?.role !== 'admin' && userStore.user?.role !== 'super_admin') {
        ElMessage.error('该账号无管理端权限')
        userStore.logout()
        return
      }
      ElMessage.success('登录成功')
      const redirect = (route.query.redirect as string) || '/dashboard'
      router.replace(redirect)
    } finally {
      loading.value = false
    }
  })
}
</script>

<style scoped>
.login-btn {
  width: 100%;
}
.login-tip {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin-top: 16px;
  color: #909399;
  font-size: 12px;
}
.login-demo-actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}
</style>
