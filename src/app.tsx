import { App } from 'antd';
import { AppstoreOutlined } from '@ant-design/icons';
import type { RequestConfig, RunTimeLayoutConfig } from '@umijs/max';
import type { ReactNode } from 'react';
import NavigationTabs from './components/NavigationTabs';
import WeightConverter from './components/WeightConverter';
import { getAuthorization } from './utils/auth';

export async function getInitialState() {
  return { appName: '公共能力参考' };
}

export const layout: RunTimeLayoutConfig = () => ({
  title: '公共能力参考',
  logo: <AppstoreOutlined style={{ fontSize: 28 }} />,
  layout: 'mix',
  navTheme: 'light',
  splitMenus: false,
  siderWidth: 224,
  fixedHeader: true,
  fixSiderbar: true,
  menu: { locale: false },
  menuProps: { 'aria-label': '主导航' },
  contentStyle: { margin: 0, padding: 0, minWidth: 0 },
  rightContentRender: () => <WeightConverter />,
  childrenRender: () => <NavigationTabs />,
});

export const request: RequestConfig = {
  timeout: 30000,
  requestInterceptors: [
    (config: RequestConfig) => {
      const token = getAuthorization();
      if (token) config.headers = { ...config.headers, Authorization: token };
      return config;
    },
  ],
};

export function rootContainer(container: ReactNode) {
  return <App>{container}</App>;
}
