import { Link } from '@umijs/max';
import { Button, Typography } from 'antd';

export default function Home() {
  return (
    <div className="page-stack">
      <div>
        <Typography.Title level={2}>公共能力参考</Typography.Title>
        <Typography.Paragraph>
          main 分支用于参考和复用公共布局、本地存储、重量计算、网络时间与旧数据迁移能力。
          业务页面及菜单由各业务分支按需配置。
        </Typography.Paragraph>
      </div>
      <div>
        <Link to="/weight-conversion">
          <Button>查看重量换算示例</Button>
        </Link>
      </div>
    </div>
  );
}
