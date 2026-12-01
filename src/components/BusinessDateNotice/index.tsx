import { Alert } from 'antd';
import type { InventoryClock } from '@/services/inventory';
import './index.less';

export default function BusinessDateNotice({
  clock,
  mode = 'display',
  className = '',
}: {
  clock: InventoryClock;
  mode?: 'display' | 'entry';
  className?: string;
}) {
  const forEntry = mode === 'entry';
  return (
    <Alert
      className={`business-date-notice ${forEntry ? 'business-date-notice--entry' : ''} ${className}`}
      showIcon
      type={clock.status === 'synced' ? 'info' : 'warning'}
      message={
        <span>
          {forEntry ? '本次登记日期' : '今日日期'}：
          <strong>{clock.currentDate || '等待网络校时'}</strong>
          {clock.currentDate && '（北京时间）'}
        </span>
      }
      description={
        !clock.synchronized || clock.status === 'holdover'
          ? clock.message
          : forEntry
            ? '系统使用保存时的网络校准时间登记，保存成功后会再次提示实际登记日期。'
            : undefined
      }
    />
  );
}
