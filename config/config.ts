import { defineConfig } from '@umijs/max';
import routes from './routes';

export default defineConfig({
  title: '公共能力参考',
  hash: true,
  history: { type: 'hash' },
  publicPath: process.env.NODE_ENV === 'production' ? './' : '/',
  routes,
  antd: {},
  model: {},
  initialState: {},
  request: {},
  locale: { default: 'zh-CN', antd: true, baseNavigator: false },
  layout: { locale: false, title: '公共能力参考' },
  mfsu: false,
  esbuildMinifyIIFE: true,
  proxy: process.env.API_PROXY_TARGET
    ? { '/api': { target: process.env.API_PROXY_TARGET, changeOrigin: true } }
    : undefined,
  headScripts: ['./iconfont/iconfont.js'],
});
