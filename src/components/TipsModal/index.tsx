import React, { useEffect } from 'react';
import { Button, Modal } from 'antd';
import { useIntl } from '@umijs/max';
import { CloseOutlined } from '@ant-design/icons';

interface tipsModalProps {
  visible: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title?: any;
  body?: any;
  hideCancel?: boolean;
  cancelText?: string;
  confirmText?: string;
  hideConfirm?: boolean;
  children?: any;
  className?: string;
  cusCloseIcon?: any;
  width?: number;
}

const TipsModal: React.FC<tipsModalProps> = (props) => {
  const {
    visible,
    onConfirm,
    onCancel,
    title,
    body,
    cancelText,
    confirmText,
    hideCancel,
    hideConfirm,
    children,
    className,
    cusCloseIcon = <CloseOutlined />,
    width = 300,
  } = props;
  const { formatMessage } = useIntl();
  return (
    <Modal
      className={`${className ?? ''} tipsModal`}
      title={title ? title : formatMessage({ id: 'common.systemTip', defaultMessage: '系统提示' })}
      open={visible}
      onCancel={onCancel}
      width={width}
      closeIcon={cusCloseIcon}
      maskClosable={false}
      footer={
        <>
          {!hideCancel && (
            <Button key="cancel" onClick={onCancel}>
              {cancelText
                ? cancelText
                : formatMessage({ id: 'common.cancle', defaultMessage: '取消' })}
            </Button>
          )}
          {!hideConfirm && (
            <Button key="confirm" type="primary" onClick={onConfirm}>
              {confirmText
                ? confirmText
                : formatMessage({ id: 'common.submit', defaultMessage: '确定' })}
            </Button>
          )}
        </>
      }
    >
      {body || children}
    </Modal>
  );
};
export default TipsModal;
