import {
  ChatDotRound,
  Grid,
  List,
  Document,
  Odometer,
  User,
  UserFilled,
  Wallet,
  Setting,
} from '@element-plus/icons-vue'
import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { userAdminPages, type AdminPageKey } from '@/constants/permissions'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { hidden: true, public: true },
    },
    {
      path: '/',
      name: 'root',
      component: () => import('@/layouts/AdminLayout.vue'),
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
          meta: { isMenu: true, text: '概览', icon: Odometer },
        },
        {
          path: 'orders',
          name: 'orders',
          component: () => import('@/views/order/OrderListView.vue'),
          meta: { isMenu: true, text: '订单管理', icon: List },
        },
        {
          path: 'workers',
          name: 'workers',
          component: () => import('@/views/worker/WorkerListView.vue'),
          meta: { isMenu: true, text: '师傅管理', icon: User },
        },
        {
          path: 'customers',
          name: 'customers',
          component: () => import('@/views/customer/CustomerListView.vue'),
          meta: { isMenu: true, text: '客户管理', icon: UserFilled },
        },
        {
          path: 'posts',
          name: 'posts',
          component: () => import('@/views/posts/PostListView.vue'),
          meta: { isMenu: true, text: '圈子审核', icon: ChatDotRound },
        },
        {
          path: 'rules',
          name: 'rules',
          component: () => import('@/views/rules/RuleListView.vue'),
          meta: { isMenu: true, text: '平台规则', icon: Document },
        },
        {
          path: 'categories',
          name: 'categories',
          component: () => import('@/views/category/CategoryListView.vue'),
          meta: { isMenu: true, text: '服务类目', icon: Grid },
        },
        {
          path: 'wallets',
          name: 'wallets',
          component: () => import('@/views/wallet/WalletListView.vue'),
          meta: { isMenu: true, text: '结算中心', icon: Wallet },
        },
        {
          path: 'admin-users',
          name: 'admin-users',
          component: () => import('@/views/admin-users/AdminUserListView.vue'),
          meta: { isMenu: true, text: '管理员权限', icon: Setting, roles: ['super_admin'] },
        },
      ],
    },
  ],
})

// 全局前置守卫：未登录（无 token）一律跳登录页，白名单仅 /login
router.beforeEach((to) => {
  const userStore = useUserStore()
  if (to.meta.public) {
    // 已登录访问登录页 → 直接进概览
    if (to.path === '/login' && userStore.token) {
      return '/dashboard'
    }
    return true
  }
  if (!userStore.token) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (!userStore.user) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.meta.roles && !to.meta.roles.includes(userStore.user.role as 'super_admin' | 'admin')) {
    return '/dashboard'
  }
  if (userStore.user.role === 'admin' && to.name) {
    const pages = userAdminPages(userStore.user)
    if (!pages.includes(to.name as AdminPageKey)) {
      return { path: '/' + (pages[0] || 'dashboard') }
    }
  }
  return true
})

export default router
