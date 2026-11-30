//table主页面操作查询
import { useState } from 'react';
import type { ReactNode } from 'react';
import { DoubleLeftOutlined, RotateLeftOutlined, UpCircleOutlined } from '@ant-design/icons';
import './style.less';

interface OperateQueryProps {
  children: ReactNode;
  ButtonDom?: ReactNode;
  onCollapse?: (flag: boolean) => void;
}

const OperateQuery: React.FC<OperateQueryProps> = (props) => {
  const { onCollapse } = props;
  const [collapsed, setCollapsed] = useState<boolean>(true); //展开收起

  const notifyCollapseChanged = () => {
    window.postMessage({
      type: 'collapseChanged',
    });
  };

  const handleCollapse = () => {
    setCollapsed(!collapsed);
    onCollapse && onCollapse(!collapsed);
    notifyCollapseChanged();
  };
  return (
    <div className="operate-query-wrapper">
      <div className="button-wrapper">
        <div className="operate-button"> {props.ButtonDom}</div>
        {props.children && (
          <div className="collapsed-icon" onClick={handleCollapse}>
            {collapsed ? (
              <DoubleLeftOutlined style={{ transform: 'rotate(90deg)' }} />
            ) : (
              <DoubleLeftOutlined style={{ transform: 'rotate(-90deg)' }} />
            )}
          </div>
        )}
      </div>
      <div className={`query-wrapper ${collapsed ? 'show' : 'hidden'}`}>{props.children}</div>
    </div>
  );
};
export default OperateQuery;
