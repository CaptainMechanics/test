import { getTimeFormat, isValidTimeFormat } from '@/utils/time';
import { CaretDownOutlined, CaretUpOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { GetProps, GetRef, Input, message } from 'antd';
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

const TimeInput = forwardRef<
  GetRef<typeof Input>,
  Omit<GetProps<typeof Input>, 'ref' | 'onChange'> & { onChange?: (value: string) => void }
>((props, ref) => {
  const { onKeyDown, onChange, value, onBlur, ...restProps } = props;
  const [interceptInputBlur, setInterceptInputBlur] = useState(false);
  const [defaultValue, setDefaultValue] = useState('00:00:00');
  const selectionStart = useRef<number>(0);
  const inputRef = useRef<GetRef<typeof Input>>(null);
  // const previous = useRef<number>(0);
  const intl = useIntl();

  useImperativeHandle(ref, () => {
    return {
      ...(inputRef.current as GetRef<typeof Input>),
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    onKeyDown && onKeyDown(e);
    if (e.keyCode === 38) {
      e.preventDefault();
      addTime();
    } else if (e.keyCode === 40) {
      e.preventDefault();
      minusTime();
    }
  };

  const minusTime = (e?: React.MouseEvent<HTMLSpanElement, MouseEvent>) => {
    e?.preventDefault();
    const timeArr: (string | number)[] = (value as string)?.split(':');
    if (timeArr.length === 3) {
      selectionStart.current = inputRef.current?.input?.selectionStart || 0;
      const index = Math.ceil((selectionStart.current + 1) / 3) - 1;
      const num = Number(timeArr[index]) - 1;
      timeArr[index] = num <= 0 ? '00' : num < 10 ? '0' + num : num;
      onChange && onChange(timeArr.join(':'));
    }
  };

  const addTime = (e?: React.MouseEvent<HTMLSpanElement, MouseEvent>) => {
    e?.preventDefault();
    const timeArr: (string | number)[] = (value as string)?.split(':');
    if (timeArr.length === 3) {
      selectionStart.current = inputRef.current?.input?.selectionStart || 0;
      const index = Math.ceil((selectionStart.current + 1) / 3) - 1;
      const num = Number(timeArr[index]) + 1;
      timeArr[index] =
        num <= 0
          ? '00'
          : num < 10
            ? '0' + num
            : num > (!index ? 23 : 59)
              ? !index
                ? 23
                : 59
              : num;
      onChange && onChange(timeArr.join(':'));
    }
  };

  const onInputFocus = () => {
    if (isValidTimeFormat(value as string)) {
      const time = getTimeFormat(value as string);
      time && setDefaultValue(time);
    }
  };

  const onInputBlur = (e: React.FocusEvent<HTMLInputElement, Element>) => {
    let inputValue = '';
    if (isValidTimeFormat(e.target.value)) {
      inputValue = getTimeFormat(e.target.value);
    }
    if (!inputValue) {
      message.error(
        intl.formatMessage({
          id: 'table.save.error',
          defaultMessage: '修改失败，请输入正确的格式',
        }),
      );
    }
    setDefaultValue(inputValue || defaultValue);
    console.log('adger', inputValue || defaultValue);
    e.target.value = inputValue || defaultValue;
    !interceptInputBlur && onBlur && onBlur(e);
    setInterceptInputBlur(false);
  };

  // const onInputWheel = (e: React.WheelEvent<HTMLInputElement>) => {
  //   e.stopPropagation()
  //   e.preventDefault()
  //   if (!previous.current || Date.now() - previous.current > 30) {
  //     previous.current = Date.now();
  //     if (e.deltaY > 0) {
  //       minusTime(e);
  //     } else if (e.deltaY < 0) {
  //       addTime(e);
  //     }
  //   }
  // };

  useEffect(() => {
    selectionStart.current > -1 &&
      inputRef.current?.input?.setSelectionRange(selectionStart.current, selectionStart.current);
    selectionStart.current = -1;
  }, [value]);

  return (
    <Input
      {...restProps}
      value={value}
      ref={inputRef}
      onKeyDown={handleKeyDown}
      onChange={(e) => {
        onChange && onChange(e.target.value);
      }}
      onFocus={onInputFocus}
      onBlur={onInputBlur}
      autoComplete="off"
      className="edit-time-picker"
      // onWheel={onInputWheel}
      suffix={
        <div
          className="arrow"
          onMouseDown={() => {
            setInterceptInputBlur(true);
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            fontSize: '12px',
            color: '#666666',
            userSelect: 'none',
          }}
        >
          <CaretUpOutlined onClick={addTime} />
          <CaretDownOutlined onClick={minusTime} />
        </div>
      }
    />
  );
});
export default TimeInput;
