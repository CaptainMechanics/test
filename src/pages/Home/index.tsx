import { Card, Empty, Typography } from 'antd';
import LocalDataPanel from '@/components/LocalDataPanel';

export default function Home() {
  return (
    <div className="page-stack">
      <div>
        <Typography.Title level={2}>首页</Typography.Title>
        <Typography.Paragraph>从这里开始开发新的页面。</Typography.Paragraph>
      </div>
      <LocalDataPanel />
      <Card>
        <Empty description="暂无业务内容" />
      </Card>
    </div>
  );
}
