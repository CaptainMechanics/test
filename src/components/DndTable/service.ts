import { requestBackend } from '@/services/backend';

interface payloadType {
  search: any;
  url: string;
  method: 'GET' | 'POST' | 'PUT';
  methodType: 'body' | 'query';
  pageNum: number;
  pageSize: number;
  status?: string;
  type?: string;
  payload?: any;
}

/*
 * 获取列表数据
 */
export async function getTableData(payload: payloadType) {
  if (payload.methodType === 'query') {
    return requestBackend(payload.url, {
      method: payload.method,
      params: {
        current: payload.pageNum,
        size: payload.pageSize,
        ...payload.search,
        ...payload.payload,
      },
      hideLoading: true,
    });
  }
  return requestBackend(payload.url, {
    method: payload.method,
    data: {
      current: payload.pageNum,
      size: payload.pageSize,
      ...payload.search,
      ...payload.payload,
    },
    hideLoading: true,
  });
}
