import { App, Avatar, Space } from 'antd';
import { AppstoreOutlined } from '@ant-design/icons';
import type { RequestConfig, RunTimeLayoutConfig } from '@umijs/max';
import type { ReactNode } from 'react';
import NavigationTabs from './components/NavigationTabs';
import WeightConverter from './components/WeightConverter';
import { getAuthorization } from './utils/auth';

export async function getInitialState() {
  return { appName: '白糖仓储' };
}

export const layout: RunTimeLayoutConfig = () => ({
  title: '白糖仓储',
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
  rightContentRender: () => (
    <Space size="middle" style={{ paddingInline: 16 }}>
      <WeightConverter />
      <Space>
        <Avatar size="small">管</Avatar>库存管理员
      </Space>
    </Space>
  ),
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
