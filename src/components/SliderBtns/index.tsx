/**
 * @desc 用于操作按钮左右侧滑动
 */
import React, { useState, useEffect, useRef } from 'react';
import { LeftCircleOutlined, RightCircleOutlined } from '@ant-design/icons';
import $ from 'jquery';
import './style.less';

interface SliderBtnsProps {
  children: any;
}

const SliderBtns: React.FC<SliderBtnsProps> = (props) => {
  const slideRef = useRef<any>(null);

  const handleSwtch = (dir: string) => {
    let left = slideRef.current.scrollLeft;
    if (dir == 'right') {
      left += 100;
    } else {
      left -= 100;
    }
    if (left < 0) {
      left = 0;
    }
    slideRef.current.scrollLeft = left;
  };
  return (
    <div className="slider_btns">
      <div className="drag">
        {/* {
                    sliderObj.isOverflow && !sliderObj.right && ()
                }
                {
                    sliderObj.isOverflow && sliderObj.right && ()
                } */}
        <div className="left" onClick={() => handleSwtch('left')}>
          {' '}
          <LeftCircleOutlined />{' '}
        </div>
        <div className="right" onClick={() => handleSwtch('right')}>
          {' '}
          <RightCircleOutlined />{' '}
        </div>
      </div>
      <div className="btns_wrapper" id="slide-wrapper" ref={slideRef}>
        <div className="btns" id="slide-btns">
          {props.children}
        </div>
      </div>
    </div>
  );
};

export default SliderBtns;
