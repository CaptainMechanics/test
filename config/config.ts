import { defineConfig } from '@umijs/max';
import routes from './routes';

export default defineConfig({
  title: '前端开发项目',
  hash: true,
  history: { type: 'hash' },
  publicPath: process.env.NODE_ENV === 'production' ? './' : '/',
  routes,
  antd: {},
  model: {},
  initialState: {},
  request: {},
  locale: { default: 'zh-CN', antd: true, baseNavigator: false },
  // 自有基础布局，避免沿用旧 ProLayout 主题和菜单接口。
  layout: false,
  mfsu: false,
  esbuildMinifyIIFE: true,
  proxy: process.env.API_PROXY_TARGET
    ? { '/api': { target: process.env.API_PROXY_TARGET, changeOrigin: true } }
    : undefined,
  headScripts: ['./iconfont/iconfont.js'],
});
