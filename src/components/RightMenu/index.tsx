import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import style from './style.less';
import NButton from '../NButton';
import $ from 'jquery';
import TipsModal from '../TipsModal';
import { notification } from 'antd';
import type { ArgsProps } from 'antd/es/notification/interface';
import { getIntl, useIntl } from '@umijs/max';
import { RightOutlined } from '@ant-design/icons';
import ReactDOM from 'react-dom';
import { debounce } from 'lodash';

interface MainProps {
  menuArr: any[];
  dom: any; //右击范围dom 一般是表格区域内
  tableData?: any[];
  rowKey?: string;
  onContextMenuBlur?: Function;
  onContextMenuFocus?: Function;
  stopPropagation?: boolean;
}

export const openNotification = (prop?: ArgsProps) => {
  const {
    message = getIntl().formatMessage({
      id: 'notificationInfo',
      defaultMessage: '请选择一条记录',
    }),
    placement = 'bottomRight',
    ...restProps
  } = prop || {};

  notification.open({
    message,
    placement,
    ...restProps,
  });
};

let time: any = null;
const RightMenu = forwardRef<{ closeMenu: () => void }, MainProps>((props, ref) => {
  const {
    menuArr,
    dom = document.body,
    tableData = [],
    rowKey = 'id,',
    onContextMenuBlur,
    onContextMenuFocus,
    stopPropagation,
  } = props;

  const [visibles, setVisible] = useState(false);

  //二次确认框
  const [open, setOpen] = useState(false);
  const [tipsProp, setTipsProp] = useState<any>({});

  const [rowId, setRowId] = useState(''); //右击行的数据id
  const [record, setRecord] = useState<any>({});

  const [client, setClient] = useState<{
    clientX: number;
    clientY: number;
    event: any;
  }>({
    clientX: 0,
    clientY: 0,
    event: null,
  });

  const rightMenuRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => {
    return {
      closeMenu: () => {
        setVisible(false);
        onContextMenuBlur?.();
      },
    };
  });

  useEffect(() => {
    if (dom) {
      dom?.addEventListener('contextmenu', handleContextMenu);
      document.addEventListener('mousedown', handleClick);

      return () => {
        // 移除事件监听
        dom?.removeEventListener('contextmenu', handleContextMenu);
        document.removeEventListener('mousedown', handleClick);
      };
    }
  }, [dom]);

  const findParentNode = useCallback(
    (target: EventTarget | null, predicate: (current: EventTarget) => boolean) => {
      if (!target) return null;

      let current = (target as any)?.parentElement;
      while (current && current !== document.documentElement) {
        if (predicate(current)) {
          return current;
        }
        current = current.parentElement;
      }
      return null;
    },
    [],
  );

  // 鼠标单击事件，当鼠标在任何地方单击时，设置菜单不显示
  const handleClick = (e: MouseEvent) => {
    setVisible((bol) => {
      if (bol) {
        const res = findParentNode(e.target, (current) => rightMenuRef.current === current);
        // reductionTwoMenuPosition();
        if (!res) {
          onContextMenuBlur && onContextMenuBlur();
          return false;
        } else {
          return true;
        }
      }
      return false;
    });
  };

  /**
   * 右键菜单位置处理
   * @param event
   */
  const handleContextMenu = (event: any) => {
    reductionTwoMenuPosition();

    setVisible((bol) => {
      if (bol) {
        onContextMenuBlur && onContextMenuBlur();
      }
      return false;
    });

    event.preventDefault();
    stopPropagation && event.stopPropagation();

    let zoom = Number(document.body.style.zoom) || 1;
    // clientX/Y 获取到的是触发点相对于浏览器可视区域左上角距离
    const clientX = event.clientX / (zoom * 1);
    const clientY = event.clientY / (zoom * 1);
    // window.innerWidth/innerHeight 获取的是当前浏览器窗口的视口宽度/高度
    const screenW = window.innerWidth / (zoom * 1);
    const screenH = window.innerHeight / (zoom * 1);
    if (rightMenuRef.current && event) {
      // 获取自定义菜单的宽度/高度
      const rootW = rightMenuRef.current.offsetWidth;
      const rootH = rightMenuRef.current.offsetHeight;
      // right为true，说明鼠标点击的位置到浏览器的右边界的宽度可以放下菜单。否则，菜单放到左边。
      // bottom为true，说明鼠标点击位置到浏览器的下边界的高度可以放下菜单。否则，菜单放到上边。
      const right = screenW - clientX > rootW;
      const left = !right;
      const bottom = screenH - clientY > rootH;
      const top = !bottom;
      if (right) {
        rightMenuRef.current.style.left = `${clientX}px`;
      }
      if (left) {
        rightMenuRef.current.style.left = `${clientX - rootW}px`;
      }
      if (bottom) {
        rightMenuRef.current.style.top = `${clientY}px`;
      }
      if (top) {
        //上方距离不确定够不够，需要判断
        const clacDistance = clientY - rootH;
        const fDistance = clacDistance > 0 ? clacDistance : 10;
        rightMenuRef.current.style.top = `${fDistance}px`;
      }
      //找右键点击时候的item数据id
      let id = $(event.target).closest('.ant-table-row').attr('data-row-key');

      //没有id也渲染菜单 因为有刷新按钮
      if (true || id) {
        setRowId(id || '');

        setVisible(true);
        onContextMenuFocus && onContextMenuFocus();

        const _record = tableData?.find((r: any) => r[rowKey] === id);
        if (_record) setRecord(_record);
      }
    }
  };

  const onCancelTipsModal = () => {
    setTipsProp({});
    setOpen(false);
  };

  const renderBtn = (item: any, level: number, disabled: boolean) => {
    let onClick: Function = () => {
      item?.onClick?.(rowId, record);
    };

    if (item.tipsProp) {
      onClick = (e: any) => {
        setTipsProp({
          ...item.tipsProp,
          onConfirm: () => {
            onCancelTipsModal();
            item?.onClick?.(rowId, record);
          },
        });
        setOpen(true);
      };
    }
    return (
      <>
        <NButton
          type={item.type || 'no-border-text-icon'}
          {...item}
          disabled={disabled}
          className={style['right_menu_btn']}
          onClick={(e: React.MouseEvent) => {
            onClick(e);
            onContextMenuBlur && onContextMenuBlur();
            setVisible(false);
          }}
        />
        {item?.children ? (
          <>
            <RightOutlined className={style['more']} />
            <div className={`contextMenu-wrap ${style[`contextMenu-wrap_${level + 1}`]}`}>
              {renderMenu(item.children, level + 1)}
            </div>
          </>
        ) : (
          <></>
        )}
      </>
    );
  };
  //所有二级菜单 还原原本位置 （右边）
  const reductionTwoMenuPosition = () => {
    try {
      let twoMenus = document.querySelectorAll('.contextMenu-wrap');
      if (twoMenus && twoMenus.length) {
        for (let i = 0; i < twoMenus.length; i++) {
          const element = twoMenus[i];
          (element as any).style.right = `0px`;
          (element as any).style.top = `0px`;
        }
      }
    } catch (err) {
      console.log(err);
    }
  };

  const onMouseEnter = (e: any) => {
    //找二级菜单dom
    try {
      let oneMenuItem = $(e.target)?.closest('.contextMenu-option');
      let twoMenu = oneMenuItem?.children('.contextMenu-wrap')[0];
      if (twoMenu) {
        let oneW = oneMenuItem[0]?.offsetWidth;
        let twoW = twoMenu?.offsetWidth;
        //页面宽高
        let GW = window.innerWidth;
        let GH = window.innerHeight;
        let { bottom, right } = twoMenu?.getBoundingClientRect();
        //移入显示二级菜单时 判断右侧 跟下面是否超出  超出调整
        if (right > GW) {
          twoMenu.style.right = `${oneW + twoW}px`;
        }
        if (bottom > GH) {
          twoMenu.style.top = `-${bottom - GH}px`;
        }
      }
    } catch (err) {
      console.log(err);
    }
  };

  const renderMenu = (arr: any[], level: number) => {
    if (!Array.isArray(arr)) {
      console.error('menuArr is not an array', arr);
      return null;
    }

    return arr.map((item: any, index: any) => {
      let disabled = !(
        (typeof item.show === 'boolean' && !!item.show) ||
        (typeof item.show === 'function' && !!item.show(record))
      );
      return (
        <div
          key={index}
          className={`contextMenu-option ${style[`contextMenu-option_${level}`]} ${disabled ? 'contextMenu-option_disabled' : ''}`}
          onMouseEnter={item?.children ? onMouseEnter : undefined}
        >
          {renderBtn(item, level, disabled)}
        </div>
      );
      if (
        (typeof item.show === 'boolean' && !!item.show) ||
        (typeof item.show === 'function' && !!item.show(record))
      ) {
      }
      return <></>;
    });
  };
  const rightMenu = (
    <>
      <div
        ref={rightMenuRef}
        className={style['contextMenu-wrap']}
        style={{
          visibility: visibles ? 'initial' : 'hidden',
          zIndex: visibles ? 99999 : -1,
        }}
      >
        {menuArr.length ? renderMenu(menuArr, 0) : <></>}
      </div>
      {open ? (
        <TipsModal visible={open} onCancel={onCancelTipsModal} {...tipsProp}></TipsModal>
      ) : (
        <></>
      )}
    </>
  );

  useEffect(() => {
    const debounceHandle = debounce(() => {
      setVisible((bol) => {
        if (bol) {
          onContextMenuBlur && onContextMenuBlur();
        }
        return false;
      });
    }, 18);
    const resizeObserver = new ResizeObserver(debounceHandle);
    resizeObserver.observe(document.body);

    return () => {
      resizeObserver.unobserve(document.body);
    };
  }, []);

  return <>{ReactDOM.createPortal(rightMenu, document.body)}</>;
});

export default RightMenu;
