import HorizontalIcon from '@/assets/playEdit/horizontalIcon.png';
import VerticalIcon from '@/assets/playEdit/verticalIcon.png';
import { generateUUID } from '@/utils/encrypt';
import { DoubleLeftOutlined } from '@ant-design/icons';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import './style.less';
export type collapseType = number;

interface MainProps {
  type?: 'horizontal' | 'vertical'; //水平(默认) | 垂直
  className?: string;
  columnDivision?: number; //分栏,默认二分栏，串联单需要处理三分栏
  statusEvent?: (status: 'start' | 'moving' | 'end', type: 'horizontal' | 'vertical') => void; //start | moving | end  移动状态函数
  allowDoubleClick?: boolean; //是否允许双击
  customDoubleClick?: (
    data: { preSiblingDom?: Element; dragDom?: HTMLDivElement; nextSiblingDom?: Element },
    type: 'horizontal' | 'vertical',
  ) => void; //自定义双击事件
  openMinWidth?: boolean; //打开最小宽度设置
  getHeight?: () => void; //向父级传滚动的高度
  minWidth?: [number | string, number | string]; //左右拖动时，两侧的最小宽度
  openMinHeight?: boolean; //打开最小高度
  minHeight?: [number, number]; //上下拖动时，两侧的最小高度
  defaultCollapse?: boolean; //默认收起
  collapse?: collapseType; //外界改变收起状态 0是初始state，小于0是展开，大于0是收起
  collapseDirection?: 'toLeft' | 'toRight' | 'toTop' | 'toBottom' | 'toBothSides'; //双击收起的时候，坍塌的方向
  doubleCollapseDirection?: 'toLeft' | 'toRight' | 'toTop' | 'toBottom'; //双击收起的时候，坍塌的方向 默认跟collapseDirection一样，【toBothSides】时需要手动设置
  disableDoubleClick?: boolean; //禁用双击
  mode?: 'line' | 'icon'; //样式
  /**折叠后是否隐藏拖拽条 */
  hideAfterCollapse?: boolean;
}

/**
 * 1、拖动改变宽度
 * 2、双击直接收起
 * */

const DragLine = forwardRef<{ collapse: boolean }, MainProps>((props, ref) => {
  const {
    type = 'horizontal',
    className,
    statusEvent,
    openMinWidth = false,
    openMinHeight = false,
    customDoubleClick,
    minWidth = [100, 400],
    minHeight = [50, 50],
    defaultCollapse,
    collapse: collapseForProps = 0,
    collapseDirection = type === 'horizontal' ? 'toBottom' : 'toLeft',
    doubleCollapseDirection = collapseDirection || (type === 'horizontal' ? 'toBottom' : 'toLeft'),
    disableDoubleClick = false,
    mode = 'line',
    hideAfterCollapse = false,
  } = props;

  const timer = useRef<NodeJS.Timeout | number>(0);
  const resize = useRef<number>(Number(sessionStorage.getItem('resize2') || '1'));
  const dragDom = useRef<HTMLDivElement | null>(null);
  const preSiblingDom = useRef<Element | null>(null);
  const nextSiblingDom = useRef<Element | null>(null);
  const maskDom = useRef<HTMLDivElement | null>(null);
  const parentDom = useRef<Element | null>(null);
  const [id] = useState<string>(`drag-btn-${generateUUID()}`);
  const [collapse, setCollapse] = useState<boolean>(false);
  const [beforeDBClickInfo, setBeforeDBClickInfo] = useState<any>({
    preWidth: 0,
    preHeight: 0,
    nextWidth: 0,
    nextHeight: 0,
  });
  const [collapseDragPosition, setCollapseDragPosition] = useState<
    'in-top' | 'in-bottom' | 'in-left' | 'in-right' | ''
  >('');
  const doubleCount = useRef(0);

  useImperativeHandle(ref, () => {
    return {
      collapse,
    };
  }, [collapse]);

  const formatwhValue = (v: number | string, type: 'w' | 'h') => {
    if (typeof v !== 'number') {
      if (v.includes('%')) {
        return (
          (parseFloat(v) / 100) *
          (parentDom.current
            ? parentDom.current[type === 'w' ? 'clientWidth' : 'clientHeight']
            : 1000)
        );
      }
    }
    return Number(v);
  };

  //收起后单击展开
  const openEvent = () => {
    preSiblingDom.current?.classList.remove('hidden-area-drag-click');
    nextSiblingDom.current?.classList.remove('hidden-area-drag-click');
    if (type === 'horizontal') {
      let preHeight = '';
      let nextHeight = '';
      if (collapseDirection === 'toBottom' || collapseDirection === 'toBothSides') {
        preHeight = `calc(100% - ${beforeDBClickInfo.nextHeight}px - 10px)`;
        nextHeight = `${beforeDBClickInfo.nextHeight}px`;
      } else if (collapseDirection === 'toTop') {
        preHeight = `${beforeDBClickInfo.preHeight}px`;
        nextHeight = `calc(100% - ${beforeDBClickInfo.preHeight}px  - 10px)`;
      }
      if (preSiblingDom.current) {
        (preSiblingDom.current as HTMLDivElement).style.height = preHeight;
      }
      if (nextSiblingDom.current) {
        (nextSiblingDom.current as HTMLDivElement).style.height = nextHeight;
      }
    }
    if (type === 'vertical') {
      let preWidth = '';
      let nextWidth = '';
      if (collapseDirection === 'toRight') {
        preWidth = `calc(100% - ${beforeDBClickInfo.nextWidth}px - 10px)`;
        nextWidth = `${beforeDBClickInfo.nextWidth}px`;
      } else if (collapseDirection === 'toLeft' || collapseDirection === 'toBothSides') {
        preWidth = `${beforeDBClickInfo.preWidth}px`;
        nextWidth = `calc(100% - ${beforeDBClickInfo.preWidth}px - 10px)`;
      }
      if (preSiblingDom.current) {
        (preSiblingDom.current as HTMLDivElement).style.width = preWidth;
      }
      if (nextSiblingDom.current) {
        (nextSiblingDom.current as HTMLDivElement).style.width = nextWidth;
      }
    }
    setCollapseDragPosition('');
    setCollapse(false);
    statusEvent && statusEvent('end', type);
  };

  const updateAreaInfo = () => {
    if (type === 'horizontal') {
      beforeDBClickInfo.preHeight = preSiblingDom.current?.clientHeight || minHeight[0];
      beforeDBClickInfo.nextHeight = nextSiblingDom.current?.clientHeight || minHeight[1];
    }
    if (type === 'vertical') {
      beforeDBClickInfo.preWidth = preSiblingDom.current?.clientWidth || minWidth[0];
      beforeDBClickInfo.nextWidth = nextSiblingDom.current?.clientWidth || minWidth[1];
    }
    setBeforeDBClickInfo({ ...beforeDBClickInfo });
  };

  //双击收起
  const collapseEvent = (collapseDirection: MainProps['collapseDirection']) => {
    if (disableDoubleClick) return;
    updateAreaInfo();
    //handle垂直的时候，隐藏左边的区域
    if (!nextSiblingDom.current || !preSiblingDom.current) return;
    if (type === 'vertical') {
      if (collapseDirection === 'toLeft') {
        (nextSiblingDom.current as unknown as HTMLDivElement).style.width = `calc(100% - ${
          hideAfterCollapse ? '0px' : '18px'
        })`;
        preSiblingDom.current.classList.add('hidden-area-drag-click');
        setCollapseDragPosition('in-left');
      }
      if (collapseDirection === 'toRight') {
        (preSiblingDom.current as unknown as HTMLDivElement).style.width = `calc(100% - ${
          hideAfterCollapse ? '0px' : '18px'
        })`;
        nextSiblingDom.current.classList.add('hidden-area-drag-click');
        setCollapseDragPosition('in-right');
      }
    }
    if (type === 'horizontal') {
      if (!nextSiblingDom.current || !preSiblingDom.current) return;
      if (collapseDirection === 'toTop') {
        (nextSiblingDom.current as unknown as HTMLDivElement).style.height = `calc(100% - ${
          hideAfterCollapse ? '0px' : '18px'
        })`;
        preSiblingDom.current.classList.add('hidden-area-drag-click');
        setCollapseDragPosition('in-top');
      }
      if (collapseDirection === 'toBottom') {
        (preSiblingDom.current as unknown as HTMLDivElement).style.height = `calc(100% - ${
          hideAfterCollapse ? '0px' : '18px'
        })`;
        nextSiblingDom.current.classList.add('hidden-area-drag-click');
        setCollapseDragPosition('in-bottom');
      }
    }

    customDoubleClick &&
      customDoubleClick(
        {
          preSiblingDom: preSiblingDom.current || void 0,
          dragDom: dragDom.current || void 0,
          nextSiblingDom: nextSiblingDom.current || void 0,
        },
        type,
      );
    setCollapse(true);
    statusEvent && statusEvent('moving', type);
  };

  const renderDragIcon = () => {
    return (
      <span className={`drag-icon ${type}-icon`}>
        <img src={type === 'horizontal' ? HorizontalIcon : VerticalIcon} alt="" />
      </span>
    );
  };
  const moveEvent = useCallback((e: MouseEvent) => {
    const { top: topDistance, left: leftDistance } =
      dragDom.current?.getBoundingClientRect() as DOMRect;
    if (type === 'vertical') {
      let distance = leftDistance - e.clientX / resize.current + 5;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (!nextSiblingDom.current || !preSiblingDom.current) return;
        if (openMinWidth) {
          if (
            preSiblingDom.current.clientWidth - (formatwhValue(minWidth[0], 'w') || 0) - distance <
            0
          )
            return; //已经拖到最左边的情况
          if (
            nextSiblingDom.current.clientWidth - (formatwhValue(minWidth[1], 'w') || 0) + distance <
            0
          )
            return; //已经拖到最右边的情况
        }
        if (collapseDirection === 'toRight') {
          (nextSiblingDom.current as HTMLDivElement).style.width = `${
            nextSiblingDom.current.clientWidth + distance
          }px`;
          (preSiblingDom.current as HTMLDivElement).style.width = `calc(100% - ${
            (nextSiblingDom.current as HTMLDivElement).style.width
          } - 10px)`;
        }
        if (collapseDirection === 'toLeft' || collapseDirection === 'toBothSides') {
          (preSiblingDom.current as HTMLDivElement).style.width = `${
            preSiblingDom.current.clientWidth - distance
          }px`;
          (nextSiblingDom.current as HTMLDivElement).style.width = `calc(100% - ${
            (preSiblingDom.current as HTMLDivElement).style.width
          } - 10px)`;
        }
        statusEvent && statusEvent('moving', type);
      }, 0);
    }

    if (type === 'horizontal') {
      let distance = topDistance - e.clientY / resize.current + 5;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (!nextSiblingDom.current || !preSiblingDom.current) return;
        if (openMinHeight) {
          if (preSiblingDom.current.clientHeight - (minHeight[0] || 0) - distance < 0) return; //已经拖到最上边的情况
          if (nextSiblingDom.current.clientHeight - (minHeight[1] || 0) + distance < 0) return; //已经拖到最下边的情况
        }
        if (collapseDirection === 'toBottom' || collapseDirection === 'toBothSides') {
          (nextSiblingDom.current as HTMLDivElement).style.height = `${
            nextSiblingDom.current.clientHeight + distance
          }px`;
          (preSiblingDom.current as HTMLDivElement).style.height = `calc(100% - ${
            (nextSiblingDom.current as HTMLDivElement).style.height
          } - 10px)`;
        }
        if (collapseDirection === 'toTop') {
          (preSiblingDom.current as HTMLDivElement).style.height = `${
            preSiblingDom.current.clientHeight - distance
          }px`;
          (nextSiblingDom.current as HTMLDivElement).style.height = `calc(100% - ${
            (preSiblingDom.current as HTMLDivElement).style.height
          } - 10px)`;
        }
        statusEvent && statusEvent('moving', type);
      }, 0);
    }
  }, []);

  const mouseupEvent = useCallback(() => {
    if (!dragDom.current) return;
    statusEvent && statusEvent('end', type); //结束移动
    dragDom.current?.classList.remove('drag-active');
    if (maskDom.current) {
      document.body.removeChild(maskDom.current);
      maskDom.current = null;
    }
    document.removeEventListener('mousemove', moveEvent);
    document.removeEventListener('mouseup', mouseupEvent);
  }, []);

  const createMask = () => {
    maskDom.current = document.createElement('div');
    maskDom.current.style.position = 'absolute';
    maskDom.current.style.top = '0';
    maskDom.current.style.left = '0';
    maskDom.current.style.width = '100%';
    maskDom.current.style.height = '100%';
    maskDom.current.style.zIndex = '9999';
    maskDom.current.style.cursor = type === 'horizontal' ? 'ns-resize' : 'ew-resize';
    maskDom.current.onmouseup = () => {
      if (maskDom.current) {
        document.body.removeChild(maskDom.current);
        maskDom.current = null;
      }
    };
    document.body.appendChild(maskDom.current);
  };

  const mousedownEvent = () => {
    if (collapse || !dragDom.current) return;
    doubleCount.current++;
    setTimeout(() => {
      if (doubleCount.current === 1) {
        // 单击
      } else if (doubleCount.current === 2) {
        !collapse && collapseEvent(doubleCollapseDirection);
      }
      doubleCount.current = 0;
    }, 200);
    preSiblingDom.current = dragDom.current?.previousElementSibling || null;
    nextSiblingDom.current = dragDom.current?.nextElementSibling || null;
    parentDom.current = dragDom.current?.parentElement || null;
    createMask();
    statusEvent && statusEvent('start', type); //开始移动
    dragDom.current?.classList.add('drag-active');
    // 鼠标按下的时候调用一下移动事件，防止第一下点击到空白处
    document.removeEventListener('mousemove', moveEvent);
    document.removeEventListener('mouseup', mouseupEvent);
    document.addEventListener('mousemove', moveEvent);
    document.addEventListener('mouseup', mouseupEvent);
  };

  useEffect(() => {
    preSiblingDom.current = dragDom.current?.previousElementSibling || null;
    nextSiblingDom.current = dragDom.current?.nextElementSibling || null;
    parentDom.current = dragDom.current?.parentElement || null;
    setTimeout(() => {
      if (defaultCollapse) {
        collapseEvent(doubleCollapseDirection);
      }
    }, 0);
  }, []);
  useEffect(() => {
    if (collapseForProps > 0) {
      collapseEvent(doubleCollapseDirection);
    }

    if (collapseForProps < 0 && collapse) {
      openEvent();
    }
  }, [collapseForProps]);

  return (
    <div
      className={`drag-btn drag-btn-${type} ${
        className || ''
      } ${collapseDirection} ${collapseDragPosition} ${id} ${mode} ${
        collapse ? 'drag-btn-collapse' : ''
      } ${hideAfterCollapse ? 'hide-after-collapse' : ''}`}
      ref={dragDom}
      onClick={() => collapse && openEvent()}
      onMouseDown={mousedownEvent}
    >
      {mode === 'line' ? (
        <div className="drops">
          <span></span>
          <span></span>
          <span></span>
        </div>
      ) : (
        renderDragIcon()
      )}
      {!disableDoubleClick && (
        <div
          className="arrow"
          onClick={() =>
            !collapse &&
            collapseEvent(
              collapseDirection === 'toBothSides'
                ? type === 'vertical'
                  ? 'toLeft'
                  : 'toBottom'
                : collapseDirection,
            )
          }
          onMouseDown={(e) => e.stopPropagation()}
        >
          <DoubleLeftOutlined
            style={{
              width: 18,
            }}
          />
        </div>
      )}
      {!disableDoubleClick && collapseDirection === 'toBothSides' && (
        <div
          className="arrow"
          onClick={() =>
            !collapse &&
            collapseEvent(
              collapseDirection === 'toBothSides'
                ? type === 'vertical'
                  ? 'toRight'
                  : 'toTop'
                : collapseDirection,
            )
          }
          onMouseDown={(e) => e.stopPropagation()}
        >
          <DoubleLeftOutlined
            style={{
              width: 18,
            }}
          />
        </div>
      )}
    </div>
  );
});

export default DragLine;
