import React, { useEffect, useRef, useState } from 'react';
import style from './style.less';

interface MainProps {
  className?: string;
  top: React.ReactNode;
  bottom: React.ReactNode;
  defaultTopHeight?: number;
  minHeight?: [number, number]; //左右拖动时，两侧的最小宽度
  draging?: (data: any) => void; //拖拽中
  dragend?: (data: any) => void; //拖拽结束
}

const VerticalDrag: React.FC<MainProps> = (props) => {
  const { top, bottom, defaultTopHeight = 200, minHeight = [100, 100], draging, dragend } = props;

  const boxRef = useRef<any>(null);
  const barRef = useRef<any>(null);
  const topRef = useRef<any>(null);
  const observerRef = useRef<any>(null);
  const timeRef = useRef<any>(null);
  const [parentNodeHeight, setParentNodeHeight] = useState(0);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      init();
      observerTop();
    }, 0);
    return () => {
      clearTimeout(initTimer);
      observerRef.current?.disconnect();
      clearTimeout(timeRef.current); // 停止监听
      observerRef.current = null; // 销毁实例
    };
  }, []);

  const init = () => {
    let parentHeight = boxRef.current?.parentNode.offsetHeight;
    setParentNodeHeight(parentHeight);
    //scrollbar要设置宽度  css 100% 不生效
    var style = document.createElement('style');
    style.innerHTML = `.bar::-webkit-scrollbar {width: ${parentHeight}px;}`;
    barRef.current.appendChild(style);
  };
  // 开始监听top大小变化
  const observerTop = () => {
    observerRef.current = new ResizeObserver(leftResize);
    observerRef.current.observe(topRef.current);
  };
  //top变化
  const leftResize = () => {
    draging?.({
      topHeight: topRef.current.offsetHeight,
      bottomHeight: boxRef.current?.parentNode.offsetHeight - topRef.current.offsetHeight,
      parentNode: boxRef.current?.parentNode,
    });
    if (timeRef.current) {
      clearTimeout(timeRef.current);
    }
    timeRef.current = setTimeout(() => {
      dragend?.({
        topHeight: topRef.current.offsetHeight,
        bottomHeight: boxRef.current?.parentNode.offsetHeight - topRef.current.offsetHeight,
        parentNode: boxRef.current?.parentNode,
      });
    }, 100);
  };

  return (
    <div className={style['drag-box']} ref={boxRef}>
      <div className={style['drag-top']} ref={topRef}>
        <div
          className={`${style['drag-bar']} bar`}
          ref={barRef}
          style={{
            height: defaultTopHeight,
            minHeight: minHeight[0],
            maxHeight: `calc(${parentNodeHeight}px - ${minHeight[1]}px)`,
          }}
        ></div>
        <div className={style['drag-line']}></div>
        <div className={style['drag-top-content']}>{top}</div>
      </div>
      <div className={style['drag-bottom']}>{bottom}</div>
    </div>
  );
};

export default VerticalDrag;
