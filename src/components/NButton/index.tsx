import React, { ReactNode, useEffect, useMemo, useRef } from 'react';
import { Button, Tooltip, Checkbox, Popconfirm, ButtonProps, Dropdown } from 'antd';
import {
  EditOutlined,
  DownSquareOutlined,
  UpSquareOutlined,
  PlusOutlined,
  SettingOutlined,
  HomeOutlined,
  PlusCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  CloseCircleFilled,
  SendOutlined,
  ShareAltOutlined,
  SearchOutlined,
  LeftOutlined,
  MinusOutlined,
  PauseOutlined,
  CaretRightOutlined,
  StarOutlined,
  StarFilled,
  DownOutlined,
  UpOutlined,
  SaveOutlined,
  ReloadOutlined,
  FileSearchOutlined,
  ProfileOutlined,
  FileTextOutlined,
  CaretDownOutlined,
  LockOutlined,
  UnlockOutlined,
  RollbackOutlined,
  FieldTimeOutlined,
  VerticalAlignTopOutlined,
  VerticalAlignBottomOutlined,
  CopyOutlined,
  FileAddOutlined,
  ScissorOutlined,
  SnippetsOutlined,
  PlayCircleOutlined,
  SyncOutlined,
  ArrowRightOutlined,
} from '@ant-design/icons';
import './index.less';
import { throttle } from '@/utils';
import DraftIcon from '../DraftIcon';
interface MainProps {
  children?: ReactNode;
  className?: string;
  type?:
    | 'text'
    | 'icon'
    | 'text_icon'
    | 'no-border-icon'
    | 'checkbox'
    | 'no-border-text'
    | 'tag-button'
    | 'no-border-text-icon'
    | 'no-border-text-frontAndBack-icon';
  //纯文本、纯图标、图标加文本、没有按钮边框的图标（比如表格里）、单选框、没有按钮边框的文字
  tagButtonType?: 'dark' | 'highlight';
  btnType?: 'primary' | 'dashed' | 'text' | 'link' | 'default';
  title: string;
  onClick?: any;
  icon?: ReactNode;
  disabled?: boolean;
  shape?: 'circle' | 'round' | undefined;
  checked?: boolean;
  style?: any;
  active?: boolean;
  // popConfirm?: boolean,
  // popTip?: string,
  backgroundColor?: string;
  antdButtonProps?: ButtonProps; //antd button 的参数
  frontAndBack?: React.ReactElement[]; //button的前后Icon
  dropdown?: any[] | null; //dropdown的菜单，如果为空或者不传，则不显示下拉
  loading?: boolean;
}

const NButton: React.FC<MainProps> = (props) => {
  const {
    className = 'draft-button az4-draft-button',
    type = 'text',
    // btnType = 'default',
    btnType = 'text',
    title,
    onClick,
    icon,
    shape = undefined,
    disabled = false,
    checked = false,
    style = {},
    active = false,
    tagButtonType,
    // popConfirm = false,
    // popTip = ''
    children,
    antdButtonProps,
    frontAndBack,
    dropdown,
  } = props;
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  const debouncedClick = useMemo(
    () => throttle((event: React.MouseEvent) => clickRef.current?.(event), 500),
    [],
  );
  useEffect(() => () => debouncedClick.cancel(), [debouncedClick]);
  const getIcons = () => {
    const cardSvg = (
      <svg
        className={`icon`}
        viewBox="0 0 1024 1024"
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        p-id="2528"
        width="20"
        height="20"
      >
        <path
          fill="currentColor"
          d="M128 576h320v320H128zM128 128h320v320H128zM576 576h320v320H576zM576 128h320v320H576z"
          p-id="2529"
        ></path>
      </svg>
    );
    const listSvg = (
      <svg
        className={`icon`}
        viewBox="0 0 1024 1024"
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        p-id="2854"
        width="20"
        height="20"
      >
        <path
          fill="currentColor"
          d="M96 128h832v192H96z m0 288h832v192H96z m0 288h832v192H96z"
          p-id="2855"
        ></path>
      </svg>
    );

    if (typeof icon === 'string') {
      switch (icon) {
        case 'edit': //编辑
          return <EditOutlined />;
        case 'expand': //展开
          return <DownSquareOutlined />;
        case 'fold': //收起
          return <UpSquareOutlined />;
        case 'newBuild': //新建
          return <PlusOutlined />;
        case 'setting': //设置
          return <SettingOutlined />;
        case 'home': //主页
          return <HomeOutlined />;
        case 'delete': //删除
          return <DeleteOutlined />;
        case 'download': //下载
          return <DownloadOutlined />;
        case 'cancel': //x
          return <CloseCircleFilled />;
        case 'search':
          return <SearchOutlined />;
        case 'leftArrow':
          return <LeftOutlined />;
        case 'minus': // 减号
          return <MinusOutlined />;
        case 'pause': //暂停
          return <PauseOutlined />;
        case 'proceed': //暂停
          return <CaretRightOutlined />;
        case 'star':
          return <StarOutlined />;
        case 'star-filled':
          return <StarFilled />;
        case 'sc-expend':
          return <DownOutlined />;
        case 'sc-fold':
          return <UpOutlined />;
        case 'refresh':
          return <ReloadOutlined />;
        case 'card':
          return cardSvg;
        case 'list':
          return listSvg;
        case 'save': // 保存
          return <SaveOutlined />;
        case 'view':
          return <FileSearchOutlined />;
        case 'customizeColumns': //自定义列
          return <ProfileOutlined />;
        case 'showDetails': //显示明细
          return <FileTextOutlined />;
        case 'LockOutlined': //锁
          return <LockOutlined />;
        case 'UnlockOutlined': //解锁
          return <UnlockOutlined />;
        case 'back':
          return <RollbackOutlined />;
        case 'time':
          return <FieldTimeOutlined />;
        case 'up':
          return <VerticalAlignTopOutlined />;
        case 'down':
          return <VerticalAlignBottomOutlined />;
        case 'copy':
          return <CopyOutlined />;
        case 'newAdd':
          return <FileAddOutlined />;
        case 'cut':
          return <ScissorOutlined />;
        case 'paste':
          return <SnippetsOutlined />;
        case 'previewVideo':
          return <PlayCircleOutlined />;
        case 'showAdoption':
          return <FileTextOutlined />;
        case 'orText':
          return <FileTextOutlined />;
        case 'quickAdd':
          return <DraftIcon type={'icon-xingzhuang'} />;
        case 'float':
          return <DraftIcon type={'icon-shanchuxian'} />;
        case 'unFloat':
          return <DraftIcon type={'icon-S'} />;
        case 'reTransfer':
          return <DraftIcon type={'icon-shanghuqianyi'} />;
        case 'openScript':
          return <DraftIcon type={'icon-shanghuqianyi'} />;
        case 'mtScript':
          return <DraftIcon type={'icon-folder-video'} />;
        case 'broadcast':
          return <DraftIcon type={'icon-Lecturexiangqingye-yibofang'} />;
        case 'unBroadcast':
          return <DraftIcon type={'icon-weibofang'} />;
        case 'quickScript':
          return <DraftIcon type={'icon-kuaisubaoti'} />;
        case 'addMaterial':
          return <DraftIcon type={'icon-xinjianpianhua'} />;
        case 'addSourceMaterial':
          return <DraftIcon type={'icon-xinjiansucai'} />;
        case 'moveToBasicScript':
          return <DraftIcon type={'icon-rudianbo'} />;
        case 'previewContent':
          return <DraftIcon type={'icon-xianshineirong'} />;
        case 'getSourceContent':
          return <DraftIcon type={'icon-quyuanwen'} />;
        case 'moveToStart':
          return <DraftIcon type={'icon-yidaokaishi'} />;
        case 'moveToEnd':
          return <DraftIcon type={'icon-yidaomowei'} />;
        case 'modifyingTrajectories':
          return <DraftIcon type={'icon-xiugaiguiji'} />;
        case 'sync':
          return <SyncOutlined />;
        case 'addTo':
          return <ArrowRightOutlined />;
        default:
          return <EditOutlined />;
      }
    }

    return icon;
  };

  const ICON = getIcons();

  const wrapDropdown = (btnDom: any) => {
    if (dropdown)
      return (
        <Dropdown
          trigger={['click']}
          menu={{ items: dropdown }}
          placement="bottomLeft"
          disabled={disabled}
        >
          <div className="dropdown-container">
            {btnDom}
            <CaretDownOutlined />
          </div>
        </Dropdown>
      );

    return btnDom;
  };

  const textButton = (
    <Button
      className={'rtr-button'}
      style={style}
      onClick={debouncedClick}
      type={btnType}
      disabled={disabled}
      {...antdButtonProps}
    >
      {title}
    </Button>
  );

  const iconButton = (
    <div title={title}>
      <Button
        className={'rtr-button'}
        style={style}
        type={btnType}
        onClick={debouncedClick}
        shape={shape}
        icon={ICON}
        disabled={disabled}
        {...antdButtonProps}
      />
    </div>
  );

  const textIconButton = (
    <Button
      className={'rtr-button'}
      style={style}
      onClick={debouncedClick}
      type={btnType}
      icon={ICON}
      disabled={disabled}
      {...antdButtonProps}
    >
      {title}
    </Button>
  );

  const noBorderTextIconButton = (
    <span className="no-border">
      <Button
        className={'rtr-button'}
        style={style}
        onClick={debouncedClick}
        type={btnType}
        icon={ICON}
        disabled={disabled}
        {...antdButtonProps}
      >
        {title}
      </Button>
    </span>
  );
  const noBorderTextFrontAndBackIconButton = (
    <span className="no-border-frontAndBackIcon">
      <Button
        className={'rtr-button'}
        style={style}
        onClick={debouncedClick}
        type={btnType}
        icon={
          <>
            {frontAndBack && frontAndBack[0]} <span className="title">{title}</span>{' '}
            {frontAndBack && frontAndBack[1]}
          </>
        }
        disabled={disabled}
        {...antdButtonProps}
      >
        <span></span>
      </Button>
    </span>
  );

  const noBorderText = (
    <span className="no-border">
      <Button
        className={'rtr-button'}
        style={style}
        onClick={debouncedClick}
        type={btnType}
        disabled={disabled}
        {...antdButtonProps}
      >
        {title}
      </Button>
    </span>
  );
  const noBorderIcon = (
    <div title={title}>
      <span className="no-border">
        <Button
          className={'rtr-button'}
          style={style}
          type={btnType}
          onClick={debouncedClick}
          shape={shape}
          icon={ICON}
          disabled={disabled}
          {...antdButtonProps}
        />
      </span>
    </div>
  );

  const radioButton = (
    <Checkbox onChange={onClick} disabled={disabled} checked={checked}>
      {title}
    </Checkbox>
  );

  const tagButton = (
    <span className={`rtr-tag-button rtr-tag-button-${tagButtonType}`} onClick={onClick}>
      {children}
    </span>
  );

  return (
    <div className={className}>
      {(() => {
        switch (type) {
          case 'text':
            return wrapDropdown(textButton);
          case 'icon':
            return wrapDropdown(iconButton);
          case 'text_icon':
            return wrapDropdown(textIconButton);
          case 'no-border-text-icon':
            return wrapDropdown(noBorderTextIconButton);
          case 'no-border-icon':
            return wrapDropdown(noBorderIcon);
          case 'checkbox':
            return wrapDropdown(radioButton);
          case 'no-border-text':
            return wrapDropdown(noBorderText);
          case 'tag-button':
            return wrapDropdown(tagButton);
          case 'no-border-text-frontAndBack-icon':
            return wrapDropdown(noBorderTextFrontAndBackIconButton);
          default:
            return wrapDropdown(textButton);
        }
      })()}
    </div>
  );
};

export default NButton;
