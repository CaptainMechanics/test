import { App } from 'antd';
import type { RequestConfig } from '@umijs/max';
import type { ReactNode } from 'react';
import { getAuthorization } from './utils/auth';

export async function getInitialState() {
  return { appName: '前端开发项目' };
}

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
