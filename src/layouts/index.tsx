import { Link, Outlet, useLocation } from '@umijs/max';
import { Layout, Menu, Typography } from 'antd';
import './index.less';

export default function BasicLayout() {
  const location = useLocation();
  return (
    <Layout className="app-layout">
      <header className="app-header">
        <Typography.Text strong>前端开发项目</Typography.Text>
        <nav aria-label="主导航">
          <Menu
            mode="horizontal"
            selectedKeys={[location.pathname]}
            items={[
              { key: '/home', label: <Link to="/home">首页</Link> },
              { key: '/table', label: <Link to="/table">表格</Link> },
              { key: '/settings', label: <Link to="/settings">配置项</Link> },
            ]}
          />
        </nav>
      </header>
      <Layout.Content className="app-content">
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
