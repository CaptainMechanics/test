import React, { useEffect } from 'react';
import NButton from '@/components/NButton';
import './style.less';
import { Button, Popconfirm, Popover, Select } from 'antd';
import { useIntl } from '@umijs/max';

interface MainProps {
  btnList: any;
  className?: string;
  disabled?: boolean;
}

const NButtonBox: React.FC<MainProps> = (props) => {
  const { btnList, className = 'rtr-button-box', disabled = false } = props;

  const intl = useIntl();

  return (
    <div className={className}>
      {btnList.map((item: any, index: any) => {
        if (!item.hasOwnProperty('show') || item.show) {
          if (item.tips) {
            return (
              <Popconfirm
                key={index}
                title={item.tips}
                description={item.description}
                onConfirm={item.event}
                okText={
                  item.okText || intl.formatMessage({ id: 'common.submit', defaultMessage: '确认' })
                }
                cancelText={intl.formatMessage({ id: 'common.cancle', defaultMessage: '取消' })}
                showCancel={item.showCancel}
                placement={item.placement || 'bottom'}
                getPopupContainer={(triggerNode) => {
                  if (item.PopupContainer) {
                    return document.body;
                  } else {
                    return triggerNode.parentElement || document.body;
                  }
                }}
              >
                <NButton
                  key={index}
                  type={item.type}
                  title={item.title}
                  btnType={item.btnType}
                  icon={item.icon}
                  disabled={disabled || item.disabled}
                  onClick={() => {}}
                  antdButtonProps={{
                    loading: item.loading,
                  }}
                />
              </Popconfirm>
            );
          }
          if (item.isPopover) {
            console.log('Popover 配置:', {
              open: item?.open,
              hasOnOpenChange: !!item?.onOpenChange,
              hasEvent: !!item.event,
              disabled: disabled || item.disabled,
            });
            return (
              <Popover
                content={item?.popContent}
                title={item?.popTitle}
                trigger={item?.trigger || 'click'} //有三种开启方式hover,focus,click
                // open={item?.open}
                // onOpenChange={item?.onOpenChange}
              >
                <NButton
                  key={index}
                  type={item.type}
                  title={item.title}
                  btnType={item.btnType}
                  icon={item.icon}
                  onClick={item.event}
                  disabled={disabled || item.disabled}
                  // checked={item.checked}
                  frontAndBack={item.frontAndBack}
                  dropdown={item.dropdown}
                  antdButtonProps={{
                    loading: item.loading,
                  }}
                />
              </Popover>
            );
          }
          return (
            <NButton
              key={index}
              type={item.type}
              title={item.title}
              btnType={item.btnType}
              icon={item.icon}
              onClick={item.event}
              disabled={disabled || item.disabled}
              checked={item.checked}
              frontAndBack={item.frontAndBack}
              dropdown={item.dropdown}
              antdButtonProps={{
                loading: item.loading,
              }}
            />
          );
        } else return <React.Fragment key={index} />;
      })}
    </div>
  );
};

export default NButtonBox;
