import React, { useEffect, useRef, useState } from 'react';
import style from './style.less';

interface MainProps {
  className?: string;
  left: React.ReactNode;
  right: React.ReactNode;
  defaultLeftWidth?: number;
  minWidth?: [number, number]; //左右拖动时，两侧的最小宽度
  draging?: (data: any) => void; //拖拽中
  dragend?: (data: any) => void; //拖拽结束
}

const HorizontalDrag: React.FC<MainProps> = (props) => {
  const { left, right, defaultLeftWidth = 200, minWidth = [100, 100], draging, dragend } = props;

  const boxRef = useRef<any>(null);
  const barRef = useRef<any>(null);
  const leftRef = useRef<any>(null);
  const observerRef = useRef<any>(null);
  const timeRef = useRef<any>(null);
  const [parentNodeWidth, setParentNodeWidth] = useState(0);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      init();
      observerLeft();
    }, 0);
    return () => {
      clearTimeout(initTimer);
      observerRef.current?.disconnect();
      clearTimeout(timeRef.current); // 停止监听
      observerRef.current = null; // 销毁实例
    };
  }, []);

  const init = () => {
    let parentWidth = boxRef.current?.parentNode.offsetWidth;
    setParentNodeWidth(parentWidth);
    //scrollbar要设置高度  css 100% 不生效
    let style = document.createElement('style');
    style.innerHTML = `.bar::-webkit-scrollbar {height: ${parentWidth}px;}`;
    barRef.current.appendChild(style);
  };
  // 开始监听left大小变化
  const observerLeft = () => {
    observerRef.current = new ResizeObserver(leftResize);
    observerRef.current.observe(leftRef.current);
  };
  //left变化
  const leftResize = () => {
    draging?.({
      leftWidth: leftRef.current.offsetWidth,
      rightWidth: boxRef.current?.parentNode.offsetWidth - leftRef.current.offsetWidth,
      parentNode: boxRef.current?.parentNode,
    });
    if (timeRef.current) {
      clearTimeout(timeRef.current);
    }
    timeRef.current = setTimeout(() => {
      dragend?.({
        leftWidth: leftRef.current.offsetWidth,
        rightWidth: boxRef.current?.parentNode.offsetWidth - leftRef.current.offsetWidth,
        parentNode: boxRef.current?.parentNode,
      });
    }, 100);
  };

  return (
    <div className={style['drag-box']} ref={boxRef}>
      <div className={style['drag-left']} ref={leftRef}>
        <div
          className={`${style['drag-bar']} bar`}
          ref={barRef}
          style={{
            width: defaultLeftWidth,
            minWidth: minWidth[0],
            maxWidth: `calc(${parentNodeWidth}px - ${minWidth[1]}px)`,
          }}
        ></div>
        <div className={style['drag-line']}></div>
        <div className={style['drag-left-content']}>{left}</div>
      </div>
      <div className={style['drag-right']}>{right}</div>
    </div>
  );
};

export default HorizontalDrag;
