import { defineConfig } from 'wxt'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: { permissions: ['activeTab', 'scripting'],
    name: 'Telegram 视频下载助手',
    description: '识别并分块下载 Telegram Web K 中的 MP4 视频。',
  },
})
