import { history, useLocation, useOutlet } from '@umijs/max';
import { HomeOutlined } from '@ant-design/icons';
import { Tabs } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import routes from '../../../config/routes';
import HomePage from '@/pages/Home';
import './index.less';

const HOME_PATH = '/home';

// Preserve each route's outlet (including its route context) while its tab stays open.
function CachedPage({ children }: { children: ReactNode }) {
  const [page] = useState(() => children);
  return <div className="navigation-tabs__page">{page}</div>;
}

export default function NavigationTabs() {
  const { pathname } = useLocation();
  const outlet = useOutlet();
  const [openedPaths, setOpenedPaths] = useState([HOME_PATH]);
  const currentRoute = routes.find((route) => route.path === pathname && 'component' in route);
  const visiblePaths =
    currentRoute && !openedPaths.includes(pathname) ? [...openedPaths, pathname] : openedPaths;

  useEffect(() => {
    if (currentRoute) {
      setOpenedPaths((previous) =>
        previous.includes(pathname) ? previous : [...previous, pathname],
      );
    }
  }, [pathname, currentRoute]);

  const closeTab = (path: string) => {
    if (path === HOME_PATH) return;
    const remaining = visiblePaths.filter((item) => item !== path);
    if (pathname === path) {
      const index = visiblePaths.indexOf(path);
      history.push(remaining[Math.max(0, index - 1)] || HOME_PATH);
    }
    setOpenedPaths(remaining);
  };

  if (!currentRoute) return outlet;

  return (
    <Tabs
      className="navigation-tabs"
      type="editable-card"
      hideAdd
      animated={false}
      activeKey={pathname}
      onChange={(path) => history.push(path)}
      onEdit={(key, action) => {
        if (action === 'remove' && typeof key === 'string') closeTab(key);
      }}
      items={visiblePaths.map((path) => ({
        key: path,
        label:
          path === HOME_PATH ? (
            <>
              <HomeOutlined /> 首页
            </>
          ) : (
            routes.find((route) => route.path === path)?.name
          ),
        closable: path !== HOME_PATH,
        forceRender: true,
        children: <CachedPage>{path === pathname ? outlet : <HomePage />}</CachedPage>,
      }))}
    />
  );
}
