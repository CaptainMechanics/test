import { CELL_EDIT_INPUT } from '@/components/DndTable/cellEditType';
import { getTableData } from '@/components/DndTable/service';
import RightMenu from '@/components/RightMenu';
import { setObjValue, showCubeLoading, validateNull } from '@/utils';
import { generateUUID } from '@/utils/encrypt';
import { mixSort } from '@/utils/sort';
import { useIntl } from '@umijs/max';
import { BackwardFilled, ForwardFilled, LeftOutlined, RightOutlined } from '@ant-design/icons';
import { getLocale } from '@umijs/max';
import type { GetProps } from 'antd';
import { Pagination, Table, version } from 'antd';
import { debounce } from 'lodash';
import { findTreeIndex } from '@/utils/tree';
import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Resizable } from 'react-resizable';
import './react-resizable.css';
import './style.less';

declare const window: Window & { currentActiveTableUUID?: string };

interface MainProps {
  _ref?: any; //ref
  columns: any[]; //表头，数据结构如下
  data?: any; //死数据传入，不推荐，要设置的内容太多，比如分页之类的
  /**
   * key-value,key对应每一列的key,value对应该行该列的值
   * */
  url?: string; //查询接口的url，推荐，可以自动规划分页等信息
  methodType?: 'body' | 'query'; //请求类型
  method?: 'GET' | 'POST' | 'PUT'; //查询接口的方式
  search?: any; //搜索的参数，会传递到查询接口的body里
  pagination?: boolean; //是否显示分页，
  payload?: any; //额外传递给查询接口body里的参数
  simplePagination?: boolean; //简洁分页模式
  disabledCheckedBox?: (record: any) => void; //自定义禁止选中的行
  refreshKey?: any;
  defaultSortColumnKey?: string; //默认排序的表头key
  defaultSort?: 'ascend' | 'descend'; //升序降序
  style?: any; //表格的样式数据
  dnd?: {
    //拖拽相关的API
    onMoveRow: Function; //drop触发时的事件，比如从A表格拖拽到B表格，那么鼠标放到B表格上，松开左键的那一刻，这个事件就会触发
    tableId: string; //表格的id标识，会在上述的onMoveRow方法里返回
    disabledInsideDrag?: boolean; //old:disabledInsideDrag禁用内部拖拽(后续会弃用此参数)
    disabledOutsideDrag?: boolean; //old:disabledOutsideDrag禁用内部向外部拖拽(后续会弃用此参数)
    disabledDrop?: boolean; //new:不允许放
    disabledDrag?: boolean; //new:不允许拖
    allowItemDragInside?: (hoverRecord: any, dragRecord: any) => boolean; //悬浮到当前行的时候，是否允许放到行内（比如串联单板块是有children的，是否是放到板块内，还是放到板块前后）
    allowItemDrop?: (
      hoverRecord: any,
      dragRecord: any,
      position: string,
      isSameTable: boolean,
      tableCheckItem: any[],
      options: { fromId: string; targetId: string },
    ) => boolean; //悬浮到当前行的时候，是否允许放（比如串联单的广告，不允许板块拖进来）
    allowItemDrag?: (hoverRecord: any, dragRecord: any) => boolean; //当前行是否允许拖（比如串联单的广告，只能整体拖动，不能单独拖拽children）
    dragImageContent?: (record: any) => string;
  };
  cellEdit?: {
    //行内编辑相关的API
    enable: boolean; //是否启用   默认为true
    onChange: Function; //行内编辑触发的事件
    onSaveError: (dataIndex: string[], type: 'null') => boolean; //行内编辑保存失败的事件
  };
  clickEvent?: Function; //行单击事件
  doubleClickEvent?: Function; //行双击事件
  fieldName?: {
    children?: string;
    records?: string;
    isObj?: boolean; //接口返回的是对象，则传入{isObj:true}
  }; //例如传入{children:'storys'}，则自动把接口返回的数据里的storys转为children字段
  rowKey?: string; //每一行的从接口数据里取的唯一标识，默认是id字段
  disabledResizable?: boolean; //表格列禁用拖拽，如果有些可以拖有些不能，则需要配合columns里的resizable:false配合使用
  rowDeleteLine?: Function; //哪些行需要显示删除线，传入一个方法自行判断
  onRowSelectionChange?: Function; //选中行变化时触发
  renderRowStyle?: Function; //更改指定行的样式
  colorFlag?: boolean; //colorMap异步数据是否拿到
  /**
   * 方法定义如下 const renderRowStyle = (record: any) => {
   *     return [
   *         {
   *             trigger: record?.name?.includes('6'), //触发的条件，如果像左边这样写的话，一定要在每一层把问号加上
   *             style: {
   *                 'color': 'yellow !important',
   *                 'font-weight': 'bold'
   *             }
   *         }
   *     ]
   * }
   * */

  onQuery?: Function; //在请求接口后回调，返回接口完整数据
  disabledMultiSelect?: boolean; //禁用多选
  disableQuery?: boolean; //为true的时候，不会进行查询。适用于进入页面时，未获取到某些数据，但是又要显示表格的情况
  contextMenu?: {
    //表格右键菜单
    menuArr: any[];
    onContextMenuBlur?: () => void; //菜单失焦后的事件
    onContextMenuFocus?: () => void; //右击后的事件
  };
  indentSize?: number; //有children的情况下，缩进的大小
  handleQueryData?: Function; //特殊处理接口请求的数据，必须return一个值，作为处理后的列表数据
  loading?: boolean; //外部控制的表格加载
  newAddSelectedMsg?: any; //快速报题、新建板块相关信息，用于默认选中
  switchLoading?: boolean; //控制内外部loading总开关
  isVerticalTable?: boolean; //是否是虚拟表格，默认不是,拖拽表格必定是虚拟列表
  clickAgainDeselect?: boolean; //是否允许点击选中取消选择
  changePaginationType?: boolean; //是否允许分页根据表格大小进行切换
  rowTableSelection?: any; //表格选择框
  bordered?: boolean; //是否开启表格列边框
  headerCellDrag?: boolean; //表头是否可以拖拽
  interceptUpdateData?: () => boolean; // 拦截更新数据操作 返回true为继续更新数据 false放弃更新
  dataUpdateCallBack?: () => void; //数据更新回调
  cellEditingStatusCallBack?: (status: boolean) => void; //表格编辑状态回调
  emptyColOccupancy?: boolean; //是否允许空列占位，默认不允许
  headerCellDrop?: (columns: any[]) => void;
  defaultPageSize?: number; //默认的每页条数
  virtual?: boolean; //是否开启虚拟表格，默认开启true,false不开启
  /**
   * 传参定义如下 rowTableSelection =  {
   *     isShow ：boolean  如果要启用需要设置true，否则不生效
   * 其他参数参考antd的rowselection配置
   * https://ant-design.antgroup.com/components/table-cn#rowselection
   *
   * }
   * */
}

let lastClickTimeStamp: number = 0;
let lastIsLeftKeyDown: boolean = false;
let lastClickRowId: string = '';
export const NULL_KEY = 'null-occupation';
const DOUBLE_CLICK_SPACE_TIME = 500;

const dragMinWidth = 20;

import { create } from 'zustand';
import { EditableCell } from './editableCell';

const useStore = create<{
  dragData: {
    record: any;
    tableId: string;
    tableCheckItem: any[];
    tableCheckData: string[];
  };
  dropData: {
    record: any;
    tableId: string;
  };
  dragStatus: { tableId: string; status: 'start' | 'end' }; //拖拽状态
  setDragData: (dragData: {
    record: any;
    tableId: string;
    tableCheckItem: any[];
    tableCheckData: string[];
  }) => void;
  setDropData: (dropData: { record: any; tableId: string }) => void;
  setDragStatus: (dragStatus: { tableId: string; status: 'start' | 'end' }) => void;
}>((set) => ({
  dragData: {} as any,
  dropData: {} as any,
  dragStatus: { tableId: '', status: 'end' }, //初始状态为end
  setDragData: (dragData: any) => set(() => ({ dragData })),
  setDropData: (dropData: any) => set(() => ({ dropData })),
  setDragStatus: (dragStatus: { tableId: string; status: 'start' | 'end' }) =>
    set(() => ({ dragStatus })),
}));

const getRenderRowClassName = (index: number, uuid: string) => `row-render-class-${index}-${uuid}`;

// 修复在 Windows Chrome 和 Edge 松开鼠标依然能拖动
const clearSelection = () => {
  if (window.getSelection) {
    const selection = window.getSelection();
    if (selection) {
      if (selection.empty) {
        // Chrome
        selection.empty();
      } else if (selection.removeAllRanges) {
        // Firefox
        selection.removeAllRanges();
      }
    }
  }
};

const ResizeableTitle = (props: any) => {
  const { resizable, onResize, onResizeStart, onResizeStop, width, title, ...restProps } = props;

  if (!width || !resizable) {
    return (
      <th {...restProps} title={!['object', 'function'].includes(typeof title) ? title : ''} />
    );
  }

  return (
    <Resizable
      width={width}
      height={0}
      onResize={onResize}
      onResizeStart={onResizeStart}
      onResizeStop={onResizeStop}
      minConstraints={[50, -Infinity]} //最小宽度
      draggableOpts={{
        enableUserSelectHack: false,
        onMouseDown: () => {
          clearSelection();
        },
      }}
    >
      <th {...restProps} title={!['object', 'function'].includes(typeof title) ? title : ''} />
    </Resizable>
  );
};

const hoverClassNameMap: any = {
  prev: 'drop-over-upward',
  next: 'drop-over-downward',
  inner: 'drop-over-inner',
  prev_level_1: 'drop-over-upward-level-1',
  next_level_1: 'drop-over-downward-level-1',
};

const ROW_EXPAND_ICON = 'ant-table-row-expand-icon';

const tableSelectionList: any[] = [];

function getItemWithinTree(tree: any, indexList: number[]) {
  let item: any = null;
  indexList.forEach((index) => {
    item = tree[index];
    if (item.children) {
      tree = item.children;
    }
  });

  return item;
}

export const getFlattenFinalData = (data: any) => {
  const rst: any = [];
  data.forEach((item: any) => {
    rst.push({ ...item });
    if (item.children) {
      rst.push(...getFlattenFinalData(item.children));
    }
  });

  return rst;
};

let tableColumnsClosure: any = {};

const DndTable: React.FC<MainProps> = (props) => {
  let {
    _ref,
    columns,
    data,
    search,
    pagination = true,
    method = 'GET',
    methodType = 'body',
    url = '',
    payload,
    disabledCheckedBox,
    refreshKey = 0,
    defaultSortColumnKey,
    defaultSort = 'descend',
    style = {},
    doubleClickEvent,
    clickEvent,
    fieldName,
    rowKey = 'id',
    cellEdit,
    disabledResizable = false,
    rowDeleteLine,
    onRowSelectionChange,
    renderRowStyle,
    onQuery,
    disabledMultiSelect = false,
    disableQuery = false,
    contextMenu,
    indentSize,
    handleQueryData,
    loading,
    newAddSelectedMsg,
    simplePagination = false,
    switchLoading = true,
    colorFlag,
    clickAgainDeselect,
    changePaginationType = false,
    rowTableSelection = {
      isShow: false,
      columnWidth: 1,
    },
    bordered,
    headerCellDrag = false,
    interceptUpdateData,
    dataUpdateCallBack,
    cellEditingStatusCallBack,
    emptyColOccupancy = true,
    headerCellDrop,
    virtual = true,
  } = props;
  const [uuid] = useState<string>(generateUUID());
  const [tableHeight, setTableHeight] = useState<number>(0);
  const [headerCellHeight, setHeaderCellHeight] = useState<number>(0);
  const tableRef = useRef<any>(null); //table dom
  const [PaginationType, setPaginationType] = useState<boolean>(); // 分页类型
  const dndRef = useRef<any>({ tableData: [], dndData: null, rowExpendKeys: [] }); //专用于同步存储表格最终数据、防止因为setFinalData异步更新数据性而导致的逻辑错误
  const intl = useIntl();
  const handleId = `${uuid}-manual-resizable-handle`;
  const [dnd, setDnd] = useState<any>(props.dnd);
  const [tableColumns, setTableColumns] = useState<any[]>([]);
  const [tableColumnsResult, setTableColumnsResult] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(props.defaultPageSize || 20);
  const [finalData, setFinalData] = useState<any[]>(data || []);
  const [flattenFinalData, setFlattenFinalData] = useState<any[]>([]);
  const [outsideLoading, setOutsideLoading] = useState<boolean>(loading || false); //外部控制的loading
  const [_loading, setLoading] = useState<boolean>(false);
  const [tableCheckData, setTableCheckData] = useState<string[]>([]); //选中条目的Rowkey
  const [tableCheckItem, setTableCheckItem] = useState<any[]>([]); //选中条目的详细信息
  const [pageCom, setPageCom] = useState<number>(1); //改变不能触发接口调用，但是又能赋值到分页里
  const [finalDataEdited] = useState<any>({}); //编辑单元格后，需要把该行数据抛出去，给外部调接口保存。->整行的数据
  const [_pagination, setPagination] = useState<any>(pagination);
  const [contextMenuRef, setContextMenuRef] = useState<any>(null);
  const [contextMenuRefKey, setContextMenuRefKey] = useState<number>(0);
  const [expandedRowKeys, setExpandedRowKeys] = useState<string[]>([]);
  const [contextMenuList, setContextMenuList] = useState<any[]>(contextMenu?.menuArr || []); //菜单
  const [spaceMenuList, setSpaceMenuList] = useState<any[]>([]); //空白区域的右键菜单内容
  const [spaceContextMenuRef, setSpaceMenuRef] = useState<any>();
  const searchParamsInit = useRef(false);
  const startDragColsDomWidth = useRef<any>(0);
  const firstDragPositionX = useRef<number>(0);
  const cellEditing = useRef<boolean>(false); //当前是否有单元格正在编辑
  const tableCheckItemRef = useRef<any[]>([]); //编辑单元格后，需要把该行变为黄色
  const flattenFinalDataRef = useRef<any>(flattenFinalData);
  const tableCheckDataRef = useRef<string[]>([]);
  const tableBody = useRef<HTMLDivElement | undefined>(undefined); // 表格body
  const tableBodyHolder = useRef<HTMLDivElement | undefined>(undefined); // 表格body
  const { dragData, dragStatus, setDragData, setDragStatus } = useStore();
  const previous = useRef<number>(0);
  const dragPrevious = useRef<number>(0);
  const keyDownPrevious = useRef<number>(0);
  const tableScrollTop = useRef<number>(0);
  const [tableVisible, setTableVisible] = useState(true);
  const [blurCounts, setBlurCounts] = useState(0);
  const adjustingColumnWidth = useRef<boolean>(false);
  const dragDataState = useRef<{
    currentTarget: HTMLDivElement;
    prevTarget: HTMLDivElement;
    dnd: MainProps['dnd'];
    dragData: {
      record: any;
      tableId: string;
      tableCheckItem: any[];
      tableCheckData: string[];
    };
    status: 'start' | 'end';
    lastRecord: any;
    dropData: { record: any; tableId: string };
    canDrop: boolean;
    dragPos: string;
    needClearBug: boolean;
  }>({} as any);
  const sortHeadSet = useRef(new Map<string, number>());
  const insideRightMenuRef = useRef<any>({});
  const outsideRightMenuRef = useRef<any>({});
  const clearBugDivRef = useRef<HTMLDivElement>(null);
  const tableWrapperRef = useRef<HTMLDivElement>(null);
  const rowHeight = useRef<number>(34);
  const dragImage = useRef<any>(null);

  useEffect(() => {
    dragImage.current = document.getElementById('custom-drag-image');
    let root = document.querySelector(':root');
    rowHeight.current = root
      ? +(getComputedStyle(root).getPropertyValue('--table-row-height')?.match(/\d+/g) || 34)
      : 0;
    // 创建 ResizeObserver 实例
    // 表格高度变化时刷新虚拟列表
    const debounceHandle = debounce(() => {
      setTableVisible(!!tableRef.current?.nativeElement?.clientHeight);
      if (tableRef.current?.nativeElement?.clientHeight) {
        setTableHeight(tableRef.current?.nativeElement.clientHeight);
      }
    }, 150);
    const resizeObserver = new ResizeObserver(debounceHandle);

    // 确保 elementRef.current 是一个有效的 DOM 元素再开始观察
    if (tableRef.current?.nativeElement) {
      resizeObserver.observe(tableRef.current?.nativeElement);
    }

    // 清理 ResizeObserver
    return () => {
      if (tableRef.current?.nativeElement) {
        resizeObserver.unobserve(tableRef.current?.nativeElement);
      }
    };
  }, []); // 空依赖数组确保只在组件挂载时运行一次

  // FIXME: 监听表格表头的高度变化 防止首次进入页面时表头高度不正确
  useEffect(() => {
    // 创建 ResizeObserver 实例
    // 表格高度变化时刷新虚拟列表
    const debounceHandle = debounce(() => {
      const headerCellHeight = header.clientHeight || 0;
      setHeaderCellHeight(headerCellHeight);
    }, 150);
    const resizeObserver = new ResizeObserver(debounceHandle);
    const header =
      (tableRef.current?.nativeElement as HTMLDivElement).getElementsByClassName(
        'ant-table-header',
      )[0] || null;
    // 确保 elementRef.current 是一个有效的 DOM 元素再开始观察
    if (header) {
      resizeObserver.observe(header);
    }

    // 清理 ResizeObserver
    return () => {
      if (header) {
        resizeObserver.unobserve(header);
      }
    };
  }, []); // 空依赖数组确保只在组件挂载时运行一次

  const tBodyHeight = useMemo(() => {
    return tableHeight - headerCellHeight;
  }, [tableHeight, headerCellHeight]);

  // 根据分页宽度，进行展示
  useEffect(() => {
    const paginationElement = document.querySelector(`.Pagination-${uuid}`);
    if (paginationElement && changePaginationType && pagination) {
      const resizeObserver = new ResizeObserver((entries) => {
        for (let entry of entries) {
          const { width } = entry.contentRect;
          // console.log('Pagination width:', width);
          // 在这里处理宽度变化
          let nMinW = 800;
          let sMinW = 500;
          if (getLocale().startsWith('en')) {
            nMinW = 1100;
            sMinW = 640;
          }
          if (sMinW < width && width < nMinW) {
            setPaginationType(true);
          } else {
            setPaginationType(false);
          }
        }
      });

      resizeObserver.observe(paginationElement);
      return () => {
        resizeObserver.unobserve(paginationElement);
      };
    }
  }, [changePaginationType, pagination]);

  useImperativeHandle(_ref, () => ({
    getTableData: () => {
      return finalData;
    },
    getCheckedData: () => {
      return tableCheckItem;
    },
    updateRowById: (id: string, newRow: any) => {
      setFinalData((data) => {
        const fd = convertToChildren([...data], (_id, row) => {
          if (_id === id) {
            return { ...row, ...newRow };
          }
        });
        fd && dndTableNotNull(fd, 'playEdit');
        return fd || data;
      });
    },
    getflattenFinalData: () => {
      return flattenFinalDataRef.current;
    },
    getTableCheckItemData: () => {
      return tableCheckItem;
    },
    updateTableData: (data: any[]) => {
      return updateTableData(data);
    },
    scrollTable,
    clearCacheSortHeader: () => {
      sortHeadSet.current.clear();
    },
  }));

  useEffect(() => {
    tableColumnsClosure[uuid] = tableColumns;
  }, [tableColumns]);

  useEffect(() => {
    setOutsideLoading(loading || false);
  }, [loading]);

  useEffect(() => {
    setPagination(pagination);
  }, [pagination]);

  useEffect(() => {
    flattenFinalDataRef.current = flattenFinalData;
    //需求：新建版块、快速报题默认选中
    validateNull(newAddSelectedMsg?.newId) && defaultSelcetedNewAdd(flattenFinalData);
  }, [flattenFinalData]);

  useEffect(() => {
    // 清空被删除的选中行
    const tableCheckItemCopy: any[] = [];
    tableCheckItemRef.current?.forEach((data) => {
      let item = flattenFinalData.find((item) => item[rowKey] === data[rowKey]);
      if (item) {
        tableCheckItemCopy.push(item);
      }
    });
    setTableCheckDataHandle(
      tableCheckItemCopy.map((item) => item[rowKey]),
      tableCheckItemCopy,
    );
  }, [flattenFinalData]);

  useEffect(() => {
    updateContextMenuList();
  }, [contextMenu, finalData]);

  useEffect(() => {
    dataUpdateCallBack && dataUpdateCallBack();
  }, [finalData]);

  const scrollTable = ({
    type,
    rows,
    delay = 600,
  }: {
    type: 'up' | 'down' | 'origin';
    rows: number | { index?: number; key?: React.Key; top?: number; center?: boolean };
    delay?: number;
  }) => {
    const tableBodyRef = tableBody.current;
    if (!tableBodyRef) {
      return;
    }
    if (type !== 'origin' && typeof rows === 'number') {
      const tableScroll = () => {
        if (type === 'up') {
          tableRef.current?.scrollTo({
            top: tableScrollTop.current - rows * rowHeight.current,
          });
        } else {
          tableRef.current?.scrollTo({
            top: tableScrollTop.current + rows * rowHeight.current,
          });
        }
      };
      delay
        ? setTimeout(() => {
            tableScroll();
          }, delay)
        : tableScroll();
    } else if (type === 'origin' && typeof rows !== 'number') {
      const tableScroll = () => {
        let config: any = rows;
        if (rows.center && typeof rows.index === 'number') {
          if (rows.index * rowHeight.current > tableBodyRef.clientHeight + tableScrollTop.current) {
            config = {
              top:
                (rows.index - 1) * rowHeight.current -
                (tableBodyRef.clientHeight || 0) / 2 +
                rowHeight.current / 2,
            };
          } else {
            return;
          }
        }
        tableRef.current?.scrollTo(config);
      };
      delay
        ? setTimeout(() => {
            tableScroll();
          }, delay)
        : tableScroll();
    }
  };

  const handleHeaderCellDragStart = (col: any) => (e: React.DragEvent<HTMLTableRowElement>) => {
    e.dataTransfer.setData('text/plain', JSON.stringify([uuid, col.key]));
    if (adjustingColumnWidth.current) {
      e.preventDefault();
    }
  };

  const handleHeaderCellDragEnter = (col: any) => (e: React.DragEvent<HTMLTableRowElement>) => {
    e.preventDefault(); // 允许放置
    !col.disabledHeaderCellDrag &&
      (e.target as HTMLElement).classList.add('head-cell-dragging-hover');
  };

  const handleHeaderCellDrop = (col: any) => (e: React.DragEvent<HTMLTableRowElement>) => {
    e.preventDefault();
    if (col.disabledHeaderCellDrag) {
      return;
    }
    let data = [];
    try {
      data = JSON.parse(e.dataTransfer.getData('text/plain') || '[]');
    } catch (e) {
      console.error(e);
    }
    (e.target as HTMLElement).classList.remove('head-cell-dragging-hover');
    if (!data.length || data[0] !== uuid) return;
    const originIndex = tableColumnsClosure[uuid].findIndex((item: any) => item.key === data[1]);
    const currentIndex = tableColumnsClosure[uuid].findIndex((item: any) => item.key === col.key);
    if (originIndex !== currentIndex) {
      const originItem = tableColumnsClosure[uuid].splice(originIndex, 1);
      tableColumnsClosure[uuid].splice(currentIndex, 0, ...originItem);
    }
    tableColumnsClosure[uuid]?.forEach((item: any, index: number) => {
      item.key && sortHeadSet.current.set(item.key, index);
    });
    headerCellDrop && headerCellDrop([...tableColumnsClosure[uuid]]);
    setTableColumns([...tableColumnsClosure[uuid]]);
  };

  const handleHeaderCellDragLeave = (e: React.DragEvent<HTMLTableRowElement>) => {
    e.preventDefault();
    (e.target as HTMLElement).classList.remove('head-cell-dragging-hover');
  };

  const handleHeaderCellResizeStart = (col: any) => (evt: any) => {
    adjustingColumnWidth.current = true;
    const index = tableColumnsClosure[uuid].findIndex((item: any) => item.key === col.key);
    firstDragPositionX.current = evt.clientX;

    // start 因为antd的table，如果给的列宽不足以撑满表格，它会自己分配宽度，实际宽度会比设置的width宽，拖动的时候会出现光标和最终位置不一致的情况
    startDragColsDomWidth.current = tableColumnsClosure[uuid][index]?.width || 0;
  };

  const handleHeaderCelResizing = (col: any) => (evt: any) => {
    const dragColIndex = tableColumnsClosure[uuid].findIndex((item: any) => item.key === col.key);
    let lastDragPositionX = evt.clientX;

    try {
      const col = tableColumnsClosure[uuid][dragColIndex];
      const gap = lastDragPositionX - firstDragPositionX.current;

      col.width = startDragColsDomWidth.current + gap;
      if (col.width < dragMinWidth) {
        col.width = dragMinWidth;
      }
      setTableColumns([...tableColumnsClosure[uuid]]);
    } catch (e) {
      console.log('拖拽失败', e);
    }
  };

  const handleHeaderCellResizeEnd = async () => {
    adjustingColumnWidth.current = false;
  };

  useEffect(() => {
    if (props.dnd) {
      if (!props.dnd.hasOwnProperty('disabledDrag'))
        props.dnd.disabledDrag = props.dnd.disabledOutsideDrag;
      if (!props.dnd.hasOwnProperty('disabledDrop'))
        props.dnd.disabledDrop = props.dnd.disabledInsideDrag;
      setDnd(props.dnd);
    }
  }, [props.dnd]);

  useEffect(() => {
    //已处理 有数据的时候也是空表格、新建无法拖入右侧表格问题
    dndRef.current.dndData = dnd ? { ...dnd } : null;
    dndTableNotNull(dndRef.current.tableData, 'dndChange');
  }, [dnd]);

  useEffect(() => {
    columns.forEach((item: any, index: number) => {
      // console.log('columns[index]', columns[index])
      if (!columns[index].dataIndex) {
        columns[index].dataIndex = item.key;
      }

      if (typeof columns[index].dataIndex === 'string')
        columns[index].dataIndex = columns[index].dataIndex.split('.');
      columns[index].align = columns[index].align || 'left';
      //如果有下拉数据Key，则需匹配对应的配置
      if (item.selectionListKey) {
        const configItem = tableSelectionList.find(
          (config: any) => config.field_name === item.selectionListKey,
        );
        if (configItem && configItem.child) {
          columns[index].selectionList = configItem.child.map((c: any) => {
            return {
              label: intl.formatMessage({ id: c.dict_name, defaultMessage: c.field_note }),
              value: c.itemValue,
            };
          });
        }
      }
      /**
       * 对表格列的数据排序支持
       */
      if (columns[index].sort || defaultSortColumnKey === item.key) {
        // columns[index].defaultSortOrder = 'ascend';
        columns[index].defaultSortOrder = defaultSort;
        columns[index].sorter = (a: any, b: any) => {
          if (a && b) return mixSort(a[columns[index].key], b[columns[index].key]);

          return 0;
        };
      }

      if (item.editable) {
        columns[index] = {
          ...columns[index],
          onCell: () => ({
            title: null, //修复鼠标移入单元格显示表头title
          }),
        };
      }

      columns[index].ellipsis = true;

      if (!columns[index].render) {
        columns[index].render = (row: any) => {
          if (!row) return '';
          // return <span dangerouslySetInnerHTML={{__html: row}}/>
          return row;
        };
      }
      columns[index] = {
        ...columns[index],
        /**
         * 表头拖拽动作,用于处理拖拽列宽的处理,拖动的过程不会渲染组件,在鼠标释放后才处理列宽
         * @param column2
         */
        onHeaderCell: (column2: any) => {
          return {
            ...column2,
            resizable:
              !disabledResizable &&
              (column2.resizable === 'true' || column2.resizable) &&
              column2.key,
            onResize: handleHeaderCelResizing(column2),
            onResizeStart: handleHeaderCellResizeStart(column2),
            onResizeStop: handleHeaderCellResizeEnd,
            draggable: headerCellDrag && !column2.disabledHeaderCellDrag,
            onDragStart: handleHeaderCellDragStart(column2),
            onDragEnter: handleHeaderCellDragEnter(column2),
            onDrop: handleHeaderCellDrop(column2),
            onDragLeave: handleHeaderCellDragLeave,
            onDragOver: (e: any) => e.preventDefault(),
          };
        },
      };
    });
    columns.sort((a, b) => {
      let prevPosition = sortHeadSet.current.get(a.key) ?? Infinity;
      let nextPosition = sortHeadSet.current.get(b.key) ?? Infinity;
      return prevPosition - nextPosition;
    });
    setTableColumns([
      ...columns,
      ...(emptyColOccupancy
        ? [
            {
              key: '',
              title: '',
              width: 'auto',
              dataIndex: [],
              sort: false,
              editable: false,
              className: 'table-header-left auto-empty-cell',
              disabledHeaderCellDrag: true,
            },
          ]
        : []),
    ]);
  }, [columns, headerCellDrag, emptyColOccupancy]);

  useEffect(() => {
    let columns = tableColumns.map((item) => {
      return {
        ...item,
        render: (_: any, record: any, ...args: any[]) => {
          if (
            cellEdit &&
            cellEdit.enable &&
            ((typeof item.editable === 'function' && item.editable(record)) ||
              (typeof item.editable === 'boolean' && item.editable))
          ) {
            return (
              <EditableCell
                editable={true}
                record={record}
                noEmoji={item.noEmoji}
                editType={item.editType || CELL_EDIT_INPUT}
                dataIndex={item.dataIndex}
                notRequired={item.notRequired}
                rowKey={rowKey}
                selectionList={item.selectionList}
                inputMaxLength={item.inputMaxLength}
                handleCellEditChange={handleCellEditChange}
                handleCellClick={handleCellClick}
                onSaveError={cellEdit?.onSaveError}
                onSetNeedClearBug={(bol: boolean) => (dragDataState.current.needClearBug = bol)}
                blurCounts={blurCounts}
              >
                {item.render ? item.render(_, record, ...args) : typeof _ === 'object' ? null : _}
              </EditableCell>
            );
          } else {
            return item.render ? item.render(_, record, ...args) : typeof _ === 'object' ? null : _;
          }
        },
      };
    });
    setTableColumnsResult(columns);
  }, [tableColumns, cellEdit, blurCounts]);

  useEffect(() => {
    const tableHeadCells = (tableRef.current?.nativeElement as HTMLElement).getElementsByTagName(
      'th',
    );
    const firstHeadCell = Array(...tableHeadCells).find(
      (cell) => !cell.classList.value.includes('ant-table-selection-column'),
    );
    // 判断数据中是否有展开数据，如果有就在第一项标题处添加样式
    if (finalData.some((item) => item.children)) {
      firstHeadCell?.classList.add('table-header-first-cell-expand');
    } else {
      firstHeadCell?.classList.remove('table-header-first-cell-expand');
    }
  }, [finalData]);

  useEffect(() => {
    onRowSelectionChange &&
      onRowSelectionChange(tableCheckData, tableCheckItemRef.current, flattenFinalData);
  }, [tableCheckData]);

  useEffect(() => {
    if (data) updateTableData(data);
  }, [data]);

  useEffect(() => {
    setPageCom(1);
  }, [search]);

  useEffect(() => {
    initCustomColor();
  }, [colorFlag]); //colorMap数据是异步的，不能第一时间拿到数据

  useEffect(() => {
    if (url !== '') {
      //查询条件不能为空
      // 判断搜索参数，如果有搜索参数，第一次请求数据时，search的key不能为空
      // searchParamsInit 是在传入search参数的情况下控制首次不去请求数据
      if (typeof search === 'object') {
        if (!!Object.keys(search).length || searchParamsInit.current) {
          //第一次请求数据做个延迟，避免请求参数没拿到
          setTimeout(() => {
            queryDataByUrl(false);
          }, 200);
        }
        if (!searchParamsInit.current && !disableQuery) {
          searchParamsInit.current = true;
        }
      } else {
        queryDataByUrl(false);
      }
    }
  }, [pageCom, pageSize, search, url, disableQuery]);

  useEffect(() => {
    // console.log("queryDataByUrl_refreshKey",url,refreshKey)
    if (url !== '' && refreshKey) {
      //refreshKey触发的搜索，不会清空复选数据，和已展开的项
      queryDataByUrl(true);
      console.log('search2', refreshKey);
    }
  }, [refreshKey]);

  useEffect(() => {
    tableBody.current =
      tableRef.current?.nativeElement?.getElementsByClassName('ant-table-tbody-virtual')[0];
    tableBodyHolder.current = tableRef.current?.nativeElement?.getElementsByClassName(
      'ant-table-tbody-virtual-holder',
    )[0];
    console.log('finalDatafinalData', [...finalData], dnd?.tableId);
    setFlattenFinalData(getFlattenFinalData(finalData));
    updateContextMenuInfo();
  }, [finalData]);

  const defaultSelcetedNewAdd = (flatData: any) => {
    //id说明 无论是版块还是稿件等最外层都有一个"条目"id,与dom上的row-key相对应
    const metData = flatData.find(
      (levlF: any) => levlF?.id === newAddSelectedMsg?.newId[dnd.tableId],
    );
    console.log('rowDom1', metData);
    if (metData) {
      setTableCheckDataHandle([metData[rowKey]], [metData]);
      newAddSelectedMsg?.newAddEvent && newAddSelectedMsg.newAddEvent();
    }
  };

  const updateContextMenuList = () => {
    if (contextMenu?.menuArr && Array.isArray(contextMenu?.menuArr)) {
      const list: any[] = [];
      const spaceList: any[] = [];
      const isNullTable = finalData.find((row: any) => row.id === NULL_KEY);
      contextMenu.menuArr.forEach((item: any) => {
        if (item.showWhenNull) {
          spaceList.push(item);
        }

        if (isNullTable) {
          if (!!item.showWhenNull) {
            list.push(item);
          }
        } else {
          list.push(item);
        }
      });
      setContextMenuList(list);
      setSpaceMenuList(spaceList);
    }
  };

  const updateContextMenuInfo = () => {
    const tableBodyHolderRef = tableBodyHolder.current;
    if (!tableBodyHolderRef) return;
    const emptyBody = tableBodyHolderRef.getElementsByClassName('ant-empty');
    if (emptyBody && emptyBody[0]) return;
    setContextMenuRef(tableBodyHolderRef);
    setSpaceMenuRef(tableBody.current);
    setContextMenuRefKey(Math.random());
  };

  //先把样式组装好
  const initCustomColor = () => {
    console.log('renderRowStyle', renderRowStyle);
    if (renderRowStyle) {
      try {
        const list: any = renderRowStyle();
        console.log('renderRowStyle list', list);
        if (list && list instanceof Array) {
          let styleStr: string = '';
          list.forEach((item: any, index: number) => {
            styleStr += ` .${getRenderRowClassName(index, uuid)} .ant-table-cell ${JSON.stringify(
              item.style,
            )
              .replace(/"/g, '')
              .replace(/,/g, ';')}`;
          });
          const style: any = document.createElement('style');
          style.type = 'text/css';
          style.innerHTML = styleStr;
          document.getElementsByTagName('head').item(0)?.appendChild(style);
        }
      } catch (e) {
        console.log('row style组装失败', e);
      }
    }
  };

  /**
   * @param isEditing 单元格是否处于编辑状态
   * @param key 每一行数据的唯一标识,默认值为id
   * */
  const handleCellClick = (isEditing: boolean) => {
    console.log('adger 当前编辑状态', isEditing);
    cellEditingStatusCallBack && cellEditingStatusCallBack(isEditing);
    cellEditing.current = isEditing;
  };

  const handleCellEditChange = (changedValue: any, record: any, dataIndex: string[]) => {
    const key = record[rowKey];
    if (key) {
      setFinalData((finalData) => {
        const tableRowIndex: number[] = findTreeIndex(finalData, (r) => r[rowKey] === key); //因为表格数据可能是树形结构，所以要找出对应的坐标，比如[2,3]代表第二条数据的children里的第3项
        if (tableRowIndex[0] > -1) {
          let targetItem = getItemWithinTree(finalData, tableRowIndex);
          //修改原表格数据，用于展示给用户看
          targetItem = setObjValue(targetItem, dataIndex, changedValue ?? '');
          //保存修改过的行数据
          finalDataEdited[key] = { ...targetItem };
          cellEdit &&
            cellEdit.onChange &&
            cellEdit.onChange(
              { [key]: { [rowKey]: key, [dataIndex.join('.')]: changedValue } },
              finalDataEdited,
              key,
            );
          dndRef.current && ((dndRef.current.tableData as any[]) = finalData);
          return [...finalData];
        } else {
          return finalData;
        }
      });
    }
  };

  //dnd表格不能为空，不然在空的时候无法触发使得外部数据拖拽到它的内部。必须在没有数据的时候，强行塞入一个空行，这一行的高度和表格的高度相等。
  const dndTableNotNull = (data: any[], type = 'news') => {
    const { dndData } = dndRef.current;
    console.log('table nut null data', uuid, data, dndRef.current, dnd, type);
    if (!dndData || (dndData?.hasOwnProperty('disabledDrop') && dndData.disabledDrop)) return;
    if (data.length === 0 || (data[0]?.key === NULL_KEY && data?.length === 1)) {
      setFinalData([
        {
          key: NULL_KEY,
          id: NULL_KEY,
        },
      ]);
    }
  };

  function convertToChildren(
    arr: any[],
    loopCallback?: (id: string, node: any) => any,
    parentPath = '', // 添加路径参数
    indexPath = 0, // 添加索引路径参数
  ) {
    if (!arr || arr.length === 0) {
      return arr;
    }
    let chidLength = 0;

    return arr.map((node, index) => {
      // 1. 避免深度复制 - 直接修改原始节点
      const keyPath = parentPath ? `${parentPath}-${index}` : `${index}`;

      // 2. 使用稳定标识符代替随机数
      const uniqueKey =
        node[rowKey || 'id'] || node?.timesliceCode || node?.entityData?.contentId_ || keyPath; // 使用索引路径

      // 3. 避免创建不必要的临时对象
      if (loopCallback) {
        const callbackResult = loopCallback(uniqueKey, node);
        if (callbackResult) {
          Object.assign(node, callbackResult);
        }
      }

      // 4. 直接添加属性到原对象
      node.key = uniqueKey;
      node.id = uniqueKey;
      node.align = 'left';
      node.dataIndex = chidLength + indexPath + index + 1;
      const childrenField = fieldName?.children || 'child';
      const children = node[childrenField];

      // 5. 优化子节点处理
      if (children && children.length > 0) {
        node.children = convertToChildren(children, loopCallback, keyPath, node.dataIndex);
        chidLength = chidLength + node.children.length;
        // 6. 避免删除操作 - 只在不同字段名时复制
        if (childrenField !== 'children') {
          // 不删除原字段，避免改变原始数据结构
        }
      } else {
        // 确保没有children属性
        delete node.children;
      }
      return node;
    });
  }

  const updateTableData = (_tableData: any[] | Record<string, any>) => {
    onQuery && onQuery(_tableData);
    const newExpandedRowKeys: string[] = [];
    function handleData(data: any[]) {
      let _data = data;
      if (handleQueryData) {
        _data = handleQueryData(data);
      }

      let fd = convertToChildren(_data, (uniqueKey: string) => {
        newExpandedRowKeys.push(uniqueKey);
      });

      if (!fd) {
        setLoading(false);
        return;
      }
      dndRef.current && ((dndRef.current.tableData as any[]) = fd);
      setFinalData(fd);
      dndTableNotNull(fd);
    }

    if (Array.isArray(_tableData)) {
      handleData(_tableData as any);
      setPagination(false);
    } else {
      //配置表格数据
      // if (tableData && requestUUID === tableData.requestUUID) {
      if (_tableData[fieldName?.records || 'records']) {
        handleData(_tableData[fieldName?.records || 'records']);
      } // 接口返回的是对象的形式,并且有处理方法的时候，直接使用
      else if (fieldName?.isObj && handleQueryData) {
        handleData(_tableData as any);
      }

      if (_tableData && _tableData.page_num) setPageCom(_tableData.page_num);
      if (_tableData && _tableData.total !== undefined) {
        setTotal(_tableData.total);
      }
    }
    // if (!currentNotResetExpandedData) {
    //   setExpandedRowKeys(newExpandedRowKeys)
    // }
    // console.log(expandedRowKeys)
    //新建串联单模板不强制展开所有数据项，由用户自己控制
    if (true) {
      setExpandedRowKeys(newExpandedRowKeys);
    }

    setLoading(false);
    showCubeLoading(false);
  };

  const queryDataByUrl = async (notClearCheckData: boolean) => {
    console.log('queryDataByUrl', disableQuery, notClearCheckData);
    if (disableQuery) return;
    setLoading(true);
    showCubeLoading(true);

    if (!notClearCheckData) {
      setTableCheckDataHandle([], []);
    }

    try {
      let data = await getTableData({
        url: url,
        method: method,
        methodType: methodType,
        search: search,
        pageNum: pageCom,
        pageSize: pageSize,
        payload: { ...payload },
      });

      if (data) {
        // setTableData(data)
        if (interceptUpdateData) {
          interceptUpdateData() && updateTableData(data);
          setLoading(false);
        } else {
          updateTableData(data);
        }
      }
    } catch (error) {
      console.log('getTableData-error:', error);
      setLoading(false);
    }
  };

  const handlePageChange = (page: any, size: any) => {
    setPageCom(page);
    setPageSize(size);
  };

  const onClick = (e: any) => {
    setPageCom(1);
    e.preventDefault();
    e.stopPropagation();
    return false;
  };

  const onClick2 = (e: any) => {
    const lastPage = Math.ceil(total / pageSize);
    setPageCom(lastPage);
    e.preventDefault();
    e.stopPropagation();
    return false;
  };

  const clickCurrentPage = (e: any) => {
    e.preventDefault();
    e.stopPropagation();
    return false;
  };

  const handleRowMouseEvent = (evt: any, record: any, type: 'down' | 'up') => {
    // 解决拖动快了选中其他文本后无法再次拖动的问题
    type === 'down' && clearSelection();
    //  如果有选择框，暂时不支持单独点击
    if (rowTableSelection.isShow) return;
    let clickAgainDeselectCopy = clickAgainDeselect;
    const target = evt.target;
    const recordKey = record[rowKey];
    const checkIndex = tableCheckData.indexOf(recordKey);
    const indexInTable = flattenFinalData.findIndex((item: any) => item[rowKey] === recordKey);
    // 点可编辑cell、点展开收起的按钮
    function isUnClickable(target: any) {
      //注意这里需要处理元素嵌套的情况，否则无法正确编辑单元格
      return target && target.classList.contains(ROW_EXPAND_ICON);
    }
    if (!record) {
      console.warn('row mouse event record error', record);
      return;
    }
    if (isUnClickable(target)) {
      return;
    }
    if (disabledCheckedBox && disabledCheckedBox(record)) {
      return;
    }
    // 当表格处于编辑状态时不触发选中点击
    // if (cellEditing.current) {
    //   return;
    // }
    if (recordKey === NULL_KEY) {
      return;
    }
    // shift
    const isShiftPress = disabledMultiSelect ? false : evt.shiftKey;
    // ctrl
    const isCtrlPress = disabledMultiSelect ? false : evt.ctrlKey;
    // 左键
    const isLeftKeyDown = evt.button === 0;

    // 判断双击还是单击
    if (isLeftKeyDown && type === 'down') {
      const currentTimeStamp: number = Date.now();
      //点击时间小于xxx毫秒，并且点击的是同一行
      if (
        currentTimeStamp - lastClickTimeStamp < DOUBLE_CLICK_SPACE_TIME &&
        lastClickRowId === recordKey
      ) {
        clickAgainDeselectCopy = false;
        if (lastIsLeftKeyDown !== isLeftKeyDown || !isLeftKeyDown) return; //左键右键各点一下，或右键两下
        handleRowDoubleClick(record);
      } else {
        handleRowClick(record);
      }
      lastClickTimeStamp = currentTimeStamp;
      lastClickRowId = recordKey;
      lastIsLeftKeyDown = isLeftKeyDown;
    }
    // 左键按下的逻辑
    if (type === 'down') {
      if (isCtrlPress) {
        //如果按了ctrl
        if (checkIndex === -1) {
          //如果选中的是之前未选中的行，则选中
          tableCheckData.push(recordKey);
          tableCheckItem.push(record);
        } else {
          //如果选中的是之前已选中的行，则反选
          tableCheckData.splice(checkIndex, 1);
          tableCheckItem.splice(checkIndex, 1);
        }
        setTableCheckDataHandle(tableCheckData, tableCheckItem);
      } else if (isShiftPress) {
        //如果按了shift，则选中tableCheckData的最后一个key与当前行之间的所有值
        if (tableCheckData.length > 0) {
          const lastKey: string = tableCheckData[tableCheckData.length - 1];
          const lastIndexInTable = flattenFinalData.findIndex(
            (row: any) => row[rowKey] === lastKey,
          );
          if (lastIndexInTable > -1) {
            let selectList: any[] = [];
            if (indexInTable > lastIndexInTable) {
              selectList = [...flattenFinalData].slice(lastIndexInTable, indexInTable + 1);
            } else if (indexInTable < lastIndexInTable) {
              selectList = [...flattenFinalData].slice(indexInTable, lastIndexInTable);
            } else {
              selectList = [flattenFinalData[lastIndexInTable]];
            }

            for (let item of selectList) {
              const key = item[rowKey];
              if (!tableCheckData.find((oldKey: string) => oldKey === key)) {
                tableCheckData.push(key);
                tableCheckItem.push(item);
                setTableCheckDataHandle(tableCheckData, tableCheckItem);
              }
            }
          }
        } else {
          //暂定若开始没有选中行按中shift也能选中
          setTableCheckDataHandle([recordKey], [record]);
        }
      } else if (isLeftKeyDown && clickAgainDeselectCopy && checkIndex > -1) {
        tableCheckData.splice(checkIndex, 1);
        tableCheckItem.splice(checkIndex, 1);
        setTableCheckDataHandle(tableCheckData, tableCheckItem);
      } else if (checkIndex === -1) {
        setTableCheckDataHandle([recordKey], [record]);
      }
    } else if (
      type === 'up' &&
      isLeftKeyDown &&
      !isShiftPress &&
      !isCtrlPress &&
      !clickAgainDeselectCopy
    ) {
      // 鼠标点击后选中单条
      setTableCheckDataHandle([recordKey], [record]);
    }
  };

  const setTableCheckDataHandle = (checkKeyData: string[], checkItemData: any[]) => {
    setTableCheckData([...checkKeyData]);
    setTableCheckItem([...checkItemData]);
    tableCheckDataRef.current = [...checkKeyData];
    tableCheckItemRef.current = [...checkItemData];
  };

  const handleRowClick = (record: any) => {
    // console.log('单击')
    clickEvent && clickEvent(record);
  };

  const handleRowDoubleClick = (record: any) => {
    doubleClickEvent && doubleClickEvent(record);
  };

  const itemRender = (_: any, type: any, originalElement: any) => {
    if (PaginationType && changePaginationType) {
      return originalElement;
    }
    const lastPage = Math.ceil(total / pageSize);

    if (type === 'prev') {
      const txt_firstPage = intl.formatMessage({
        id: 'table.pagination.home',
        defaultMessage: '首页',
      });
      return (
        <span className={'pagination-home-page'}>
          <a title={txt_firstPage} onClick={onClick} style={{ padding: '0 5px' }}>
            {simplePagination ? <BackwardFilled style={{}} /> : txt_firstPage}
          </a>
          <a style={{ padding: '0 8px' }}>
            <LeftOutlined />
          </a>
        </span>
      );
    }

    if (type === 'next') {
      const txt_lastPage = intl.formatMessage({
        id: 'table.pagination.last',
        defaultMessage: '尾页',
      });
      const txt_sum = intl.formatMessage({ id: 'table.pagination.sum', defaultMessage: '共' });
      const txt_page = intl.formatMessage({ id: 'table.pagination.page', defaultMessage: '页' });
      return (
        <span className={'pagination-end-page'}>
          <a title="下一页" style={{ padding: '0 8px' }}>
            <RightOutlined />
          </a>
          <a title={txt_lastPage} style={{ padding: '0 5px' }} onClick={onClick2}>
            {simplePagination ? <ForwardFilled style={{}} /> : txt_lastPage}
          </a>
          {!simplePagination && (
            <span
              title=""
              style={{ padding: '0 10px' }}
              className={'page-total'}
              onClick={clickCurrentPage}
            >
              {txt_sum}
              <span style={{ padding: '0 8px' }}>{!Number(lastPage) ? 1 : lastPage}</span>
              {txt_page}
            </span>
          )}
        </span>
      );
    }

    return originalElement;
  };

  const handleRowExpand = (flag: boolean, record: any) => {
    const id = record[rowKey];
    if (!id) {
      console.warn('展开id不存在');
      return;
    }
    setExpandedRowKeys((expandedRowKeys) => {
      if (flag) {
        if (!expandedRowKeys.find((key: string) => key === id)) expandedRowKeys.push(id);
      } else {
        return expandedRowKeys.filter((key: string) => key !== id);
      }
      return [...expandedRowKeys];
    });
  };

  /**
   * 列表分页、排序、筛选时触发
   * 1、解决排序，shift数据选中问题
   * */
  const handleTableChange = (_: any, __: any, sorter: any, extra: any) => {
    const { action, currentDataSource } = extra;
    if (action === 'sort') {
      setFlattenFinalData([...currentDataSource]);
      console.log('sorterChange', sorter, extra, flattenFinalData);
    }
  };

  const renderTotalNumber = (total: number) => {
    return (
      <span className="pagination-total">
        {intl
          .formatMessage({ id: 'table.totalRecordsTips', defaultMessage: '共 $N$ 条记录' })
          .replace('$N$', total.toString())}
      </span>
    );
  };

  useEffect(() => {
    const dragOverHandle = (event: DragEvent) => {
      const isTableBody = (event.target as HTMLDivElement)?.classList?.contains('ant-table-tbody');
      if (isTableBody) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      }
      if (
        (!previous.current || Date.now() - previous.current > 30) &&
        dragDataState.current.dnd &&
        dragDataState.current.status === 'start' &&
        !dragDataState.current.dnd.disabledDrop
      ) {
        dragDataState.current.canDrop = false;
        previous.current = Date.now();
        if (tableBody.current?.contains(event.target as HTMLDivElement)) {
          const { dnd, dropData, dragData } = dragDataState.current;
          dragDataState.current.canDrop = false;
          if (dragDataState.current.currentTarget !== event.target) {
            dragDataState.current.prevTarget = dragDataState.current.currentTarget;
            dragDataState.current.currentTarget = event.target as HTMLDivElement;
          }
          if (dragDataState.current.prevTarget) {
            (dragDataState.current.prevTarget as HTMLDivElement).dataset.class = '';
          }
          let dragPos = '';
          if (isTableBody) {
            const isSameTable = dragData.tableId === dnd.tableId;
            const allowItemDrop = dnd?.allowItemDrop
              ? dnd.allowItemDrop(
                  { id: NULL_KEY, key: NULL_KEY },
                  dragData.record,
                  'prev',
                  isSameTable,
                  dragData.tableCheckItem,
                  { fromId: dragData.tableId, targetId: dnd.tableId },
                )
              : false;
            if (allowItemDrop) {
              const bodyChildren = tableBody.current?.getElementsByClassName('ant-table-row');
              if (bodyChildren?.length) {
                dragDataState.current.currentTarget = bodyChildren[
                  bodyChildren?.length - 1
                ] as HTMLDivElement;
                (dragDataState.current.currentTarget as HTMLDivElement).dataset.class =
                  hoverClassNameMap['next'];
                dragDataState.current.canDrop = true;
              }
            }
          } else if (dropData && dragData) {
            if (dropData?.record?.key === NULL_KEY) {
              dragPos = 'prev';
            } else {
              const hoverBoundingRect = (event.target as HTMLDivElement)?.getBoundingClientRect();
              const allowItemDragInside = dnd.allowItemDragInside
                ? dnd.allowItemDragInside(dropData?.record, dragData?.record)
                : false;
              //拖着被拖拽行时，鼠标的指针位置
              const mouseY = event.pageY;
              let { y, height } = hoverBoundingRect;
              //被悬浮的那一行中线的位置
              const middleLineY = y + height / 2;
              //被悬浮的那一行三分之一线的位置
              const oneThirdLineY = y + height / 3 + 2;
              //被悬浮的那一行三分之二线的位置
              const twoThirdLineY = y + (height / 3) * 2 - 2;
              if (!allowItemDragInside) {
                if (mouseY >= y && mouseY < middleLineY) {
                  dragPos = 'prev';
                } else if (mouseY >= middleLineY && mouseY <= y + height) {
                  dragPos = 'next';
                }
              } else {
                if (mouseY >= y && mouseY < oneThirdLineY) {
                  dragPos = 'prev';
                } else if (mouseY >= oneThirdLineY && mouseY < twoThirdLineY) {
                  dragPos = 'inner';
                } else if (mouseY >= twoThirdLineY && mouseY <= y + height) {
                  dragPos = 'next';
                }
              }
            }
            const optableIds = { fromId: dragData.tableId, targetId: dnd.tableId }; //流程上需要控制拖拽来源
            const isSameTable = dragData.tableId === dnd.tableId;
            const allowItemDrop = dnd.allowItemDrop
              ? dnd.allowItemDrop(
                  dropData.record,
                  dragData.record,
                  dragPos,
                  isSameTable,
                  dragData.tableCheckItem,
                  optableIds,
                )
              : true;
            //如果悬浮到已勾选的行上方(前提是在同一个表格内，不同表格可能会有相同id的稿件，目前流程上也允许放,后台已过滤)，则不允许drop
            if (
              (dragData.tableCheckData.includes(dropData.record.key) && isSameTable) ||
              !allowItemDrop
            ) {
              dragDataState.current.canDrop = false;
              (dragDataState.current.currentTarget as HTMLDivElement).dataset.class = '';
            } else {
              let dp: string = dragPos;
              if ((event.target as HTMLDivElement)?.classList.contains('ant-table-row-level-1')) {
                dp += `_level_1`;
              }
              dragDataState.current.dragPos = dragPos;
              if (dragDataState.current.currentTarget) {
                (dragDataState.current.currentTarget as HTMLDivElement).dataset.class =
                  hoverClassNameMap[dp];
              }
              dragDataState.current.canDrop = true;
              if (dragPos === 'inner') {
                setTimeout(() => {
                  handleRowExpand(true, { [rowKey]: dropData.record.key });
                }, 0);
              }
            }
          }
        }

        const bodyDomInfo = tableBody.current?.getBoundingClientRect();
        const bottom = (bodyDomInfo?.bottom || 0) - event.pageY;
        const top = event.pageY - (bodyDomInfo?.top || 0);
        if (
          event.pageX >= (bodyDomInfo?.x || 0) &&
          event.pageX <= (bodyDomInfo?.x || 0) + (bodyDomInfo?.width || 0)
        ) {
          if (bottom <= 20) {
            tableRef.current?.scrollTo({
              top: tableScrollTop.current + (20 - (bottom < 0 ? 0 : bottom)),
            });
          } else if (top <= 20) {
            tableRef.current?.scrollTo({
              top: tableScrollTop.current + -(20 - (top < 0 ? 0 : top)),
            });
          }
        }
      }
    };

    const interceptMousemove = (e: MouseEvent) => {
      if (dragDataState.current.status === 'start') {
        setDragStatus({ tableId: uuid, status: 'end' });
        dragDataState.current.needClearBug = true;
      }
      // FIXME antd虚拟表格有bug，如果没有按下去移动鼠标就阻止冒泡
      if (dragDataState.current.needClearBug || !e.buttons) {
        e.stopPropagation();
      }
    };
    const clearListener = (e: any) => {
      dragDataState.current.canDrop = false;
      const mouseDownEvent = new MouseEvent('mouseup', {});
      if (dragDataState.current.needClearBug) {
        dragDataState.current.needClearBug = false;
        clearBugDivRef.current?.dispatchEvent(mouseDownEvent);
      }
      // FIXME antd虚拟表格bug 点击滚动条无法失焦
      if (
        typeof e?.target?.className === 'string' &&
        e.target?.className?.includes('table-tbody-virtual-scrollbar')
      ) {
        setBlurCounts((n) => n + 1);
      }
    };
    const dropHandle = (event: DragEvent) => {
      setDragStatus({ tableId: uuid, status: 'end' });
      const { dnd, lastRecord, dragData, canDrop } = dragDataState.current;
      if (dnd && !dnd?.disabledDrop && event.target === tableBody.current) {
        console.log('adger', '拖拽放入空白区');
        if (dragDataState.current.currentTarget) {
          (dragDataState.current.currentTarget as HTMLDivElement).dataset.class = '';
        }
        dragDataState.current.status = 'end';
        dragDataState.current.needClearBug = true;
        setDragStatus({ tableId: uuid, status: 'end' });
        dnd?.onMoveRow &&
          dragData.tableCheckItem?.length &&
          canDrop &&
          dnd?.onMoveRow(
            dragData.tableCheckItem,
            lastRecord,
            dragData.tableId,
            dnd?.tableId,
            'next',
            !lastRecord,
          );
        dragDataState.current.canDrop = false;
      }
    };
    const onDragLeave = () => {
      if (dragDataState.current.currentTarget) {
        (dragDataState.current.currentTarget as HTMLDivElement).dataset.class = '';
        console.log('adger', '拖拽离开');
      }
    };
    const dragHandle = (e: DragEvent) => {
      if (
        (!dragPrevious.current || Date.now() - dragPrevious.current > 18) &&
        dragImage.current &&
        e.clientX &&
        e.clientY &&
        dragDataState.current.status === 'start'
      ) {
        dragPrevious.current = Date.now();
        dragImage.current.style.display = 'block';
        dragImage.current.style.left = e.clientX + 5 + 'px';
        dragImage.current.style.top = e.clientY + 5 + 'px';
      }
    };

    if (dnd && !dnd?.disabledDrop && tableVisible) {
      console.log('adger', dnd, dnd?.tableId, uuid);
      document.addEventListener('drag', dragHandle);
      document.addEventListener('drop', dropHandle);
      document.addEventListener('dragleave', onDragLeave);
      document.addEventListener('dragover', dragOverHandle);
      document.addEventListener('mousemove', interceptMousemove, { capture: true });
      document.addEventListener('mousedown', clearListener, { capture: true });
    }
    return () => {
      document.removeEventListener('drag', dragHandle);
      document.removeEventListener('drop', dropHandle);
      document.removeEventListener('dragleave', onDragLeave);
      document.removeEventListener('dragover', dragOverHandle);
      document.removeEventListener('mousemove', interceptMousemove, { capture: true });
      document.removeEventListener('mousedown', clearListener, { capture: true });
    };
  }, [dnd?.disabledDrop, tableVisible]);

  useEffect(() => {
    dragDataState.current.dnd = dnd;
  }, [dnd]);

  useEffect(() => {
    dragDataState.current.dragData = dragData;
  }, [dragData]);

  useEffect(() => {
    dragDataState.current.status = dragStatus.status;
    if (dragImage.current) {
      if (dragStatus.status === 'end') {
        dragImage.current.style.display = 'none';
      }
    }
  }, [dragStatus]);

  useEffect(() => {
    dragDataState.current.lastRecord = finalData?.length ? finalData[finalData?.length - 1] : null;
  }, [finalData]);

  useEffect(() => {
    if (dragStatus.status === 'start') {
      outsideRightMenuRef.current?.closeMenu?.();
      insideRightMenuRef.current?.closeMenu?.();
    }
  }, [dragStatus.status]);

  const draggable = (record: any) => {
    if (!record) return false;
    if (dnd && !dnd?.disabledDrag && dnd.hasOwnProperty('allowItemDrag')) {
      if (typeof dnd.allowItemDrag === 'function') return dnd.allowItemDrag(record);

      return !!dnd.allowItemDrag;
    }
    return dnd && !dnd?.disabledDrag && record && record.key !== NULL_KEY;
  };

  const onRow: GetProps<typeof Table<Record<string, any>>>['onRow'] = (record) => {
    return {
      draggable: draggable(record),
      className: `${dragStatus.status === 'start' ? 'dragging-row' : ''}`,
      onMouseDown: (evt: any) => handleRowMouseEvent(evt, record, 'down'),
      onMouseUp: (evt: any) => handleRowMouseEvent(evt, record, 'up'),
      onDragStart: (e) => {
        const title = record.name || record.title || record.story?.name || '';
        dragImage.current.innerText = dnd?.dragImageContent ? dnd?.dragImageContent(record) : title;
        e.dataTransfer.effectAllowed = 'move';
        const empty = document.getElementById('custom-drag-empty-image');
        empty && e.dataTransfer.setDragImage(empty, 0, 0);
        e.dataTransfer.setData('table-drag-type', 'drag');
        setDragStatus({ tableId: uuid, status: 'start' });
        let tableCheckItem = tableCheckItemRef.current;
        let tableCheckData = tableCheckDataRef.current;
        if (!tableCheckDataRef.current.find((item) => item === record[rowKey])) {
          tableCheckItem = [record];
          tableCheckData = [record[rowKey]];
          setTableCheckDataHandle(tableCheckData, tableCheckItem);
        }
        setDragData({
          record,
          tableId: dnd?.tableId,
          tableCheckItem,
          tableCheckData,
        });
        console.log('adger', '拖拽开始');
      },
      onDragEnd: () => {
        setDragStatus({ tableId: uuid, status: 'end' });
      },
      onDragOver: (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      },
      onDragEnter: () => {
        dragDataState.current.dropData = { record, tableId: dnd?.tableId };
        console.log('adger', '拖拽进入');
      },
      onDragLeave: (event) => {
        (event.target as HTMLDivElement).dataset.class = '';
        console.log('adger', '拖拽离开条目');
      },
      onDrop: (event) => {
        console.log('adger', '拖拽放入', dragDataState.current);
        if (dnd && !dnd?.disabledDrop) {
          let inIntoNullTable = record.key === NULL_KEY;
          const { dragData, dropData, dragPos, canDrop } = dragDataState.current;
          dragDataState.current.status = 'end';
          dragDataState.current.needClearBug = true;
          setDragStatus({ tableId: uuid, status: 'end' });
          (event.target as HTMLDivElement).dataset.class = '';
          /**
           * 参数说明
           * 参数1 ： 被拖拽的行、可多选。是个数组
           * 参数2 ： 放置的行
           * 参数3 ： 被拖拽的表格id（DndTable.dnd.tableId）
           * 参数4 ： 放置的表格id，同上
           * 参数5 ： 位置（放的时候，如果鼠标在放置行的水平中线以上是prev，以下是next）
           * 参数6 ： 是否拖进了一个没有数据的空的dndtable
           * */
          dnd?.onMoveRow &&
            dragData.tableCheckItem?.length &&
            canDrop &&
            dnd?.onMoveRow(
              dragData.tableCheckItem,
              dropData.record,
              dragData.tableId,
              dropData.tableId,
              dragPos,
              inIntoNullTable,
            );
          dragDataState.current.canDrop = false;
        }
      },
    };
  };

  useEffect(() => {
    console.log('adger', version);
    const func = () => {
      window.currentActiveTableUUID = uuid;
    };
    tableRef.current?.nativeElement?.addEventListener('mousedown', func);
    return () => {
      tableRef.current?.nativeElement?.removeEventListener('mousedown', func);
    };
  }, []);

  // 鼠标事件
  const onTableWrapperKeyDown = (evt: any) => {
    if (evt.target === evt.currentTarget) {
      if ((evt.ctrlKey || evt.metaKey) && evt.key.toLocaleLowerCase() === 'a') {
        evt.preventDefault(); // 阻止默认的全选行为（选择整个页面）
      }
      requestAnimationFrame(keyDownCallback.bind(null, evt));
    }
  };

  const keyDownCallback = (evt: any) => {
    if (!keyDownPrevious.current || Date.now() - keyDownPrevious.current > 30) {
      keyDownPrevious.current = Date.now();
      const _flattenData = flattenFinalDataRef.current;
      // 上箭头
      const isArrowUp = evt.keyCode === 38;
      // 下箭头
      const isArrowDown = evt.keyCode === 40;
      // Ctrl + A 全选
      let isCtrlA = false;
      if ((evt.ctrlKey || evt.metaKey) && evt.key.toLocaleLowerCase() === 'a') {
        isCtrlA = true;
      }
      if (window.currentActiveTableUUID === uuid) {
        if (tableCheckDataRef.current?.length > 0) {
          if (
            isCtrlA &&
            !disabledMultiSelect &&
            !rowTableSelection.isShow &&
            !(tableCheckItem?.length === 1 && tableCheckItem[0][rowKey] === NULL_KEY)
          ) {
            setTableCheckDataHandle(
              _flattenData.map((item: any) => item[rowKey]),
              [..._flattenData],
            );
          } else {
            const currentLastSelectRowKey =
              tableCheckDataRef.current[tableCheckDataRef.current.length - 1];
            const currentRowIndex = _flattenData.findIndex(
              (row: any) => row[rowKey] === currentLastSelectRowKey,
            );
            if (currentRowIndex === -1) return;

            let targetRow: any = null;
            if (isArrowUp) {
              //   如果当前已经选中第一个，则不做响应
              if (currentRowIndex === 0) return;
              targetRow = _flattenData[currentRowIndex - 1];
            }

            if (isArrowDown) {
              if (currentRowIndex === _flattenData.length - 1) return;
              targetRow = _flattenData[currentRowIndex + 1];
            }
            if (!targetRow) return;

            const mockEvt: any = {
              button: 0,
              shiftKey: false,
              ctrlKey: false,
            };
            handleRowMouseEvent(mockEvt, targetRow, 'down');
            handleRowMouseEvent(mockEvt, targetRow, 'up');
            let downRowNumber = currentRowIndex + 2;
            let upRowNumber = currentRowIndex - 1;
            if (isArrowDown || isArrowUp) {
              if (
                tableScrollTop.current >
                (isArrowDown ? downRowNumber : upRowNumber) * rowHeight.current
              ) {
                scrollTable({
                  type: 'up',
                  rows:
                    (tableScrollTop.current -
                      (isArrowDown ? downRowNumber - 1 : upRowNumber) * rowHeight.current) /
                    rowHeight.current,
                  delay: 0,
                });
              } else if (
                tableScrollTop.current + tBodyHeight <
                (isArrowDown ? downRowNumber : upRowNumber) * rowHeight.current
              ) {
                scrollTable({
                  type: 'down',
                  rows:
                    ((isArrowDown ? downRowNumber : upRowNumber + 1) * rowHeight.current -
                      (tableScrollTop.current + tBodyHeight)) /
                    rowHeight.current,
                  delay: 0,
                });
              }
            }
          }
        }
      }
    }
  };

  return (
    <>
      <div
        className={`draft-table-container az4-draft-table-container components-table-drag-sorting ${
          !rowTableSelection.isShow && 'table-selection'
        }`}
        tabIndex={0}
        ref={tableWrapperRef}
        onKeyDown={onTableWrapperKeyDown}
      >
        <Table<Record<string, any>>
          ref={tableRef}
          id={uuid}
          virtual={virtual}
          components={{
            header: {
              cell: ResizeableTitle,
            },
          }}
          className={uuid}
          rowKey={rowKey}
          columns={tableColumnsResult}
          dataSource={[...finalData]}
          loading={switchLoading && (_loading || outsideLoading)}
          pagination={false}
          scroll={{ y: tBodyHeight }}
          onRow={onRow}
          rowSelection={{
            type: 'checkbox',
            selectedRowKeys: finalData[0]?.key === NULL_KEY ? [] : tableCheckData,
            ...rowTableSelection,
          }}
          onScroll={(e) => {
            tableScrollTop.current = (e.target as any)?.scrollTop || 0;
          }}
          style={{
            '--ant-table-header-height': `${headerCellHeight}px`,
            '--table-null-cell-height': `${tBodyHeight - 2}px`,
            zoom: 1 / Number(sessionStorage.getItem('resize2') || 1),
            ...style,
          }}
          rowClassName={(record: any, index: number, indent: number) => {
            let renderRowClassName: string = '';
            if (renderRowStyle) {
              const list: any = renderRowStyle(record);
              if (list && list instanceof Array) {
                renderRowClassName = list
                  .map((item, index) => {
                    return !!item.trigger ? `${getRenderRowClassName(index, uuid)}` : '';
                  })
                  .filter((_) => _)
                  .join(' ');
              }
            }
            return `${cellEdit && cellEdit.enable ? 'editable-row' : ''} ${
              rowDeleteLine ? (rowDeleteLine(record) ? 'row-deleted' : '') : ''
            } ${index % 2 ? 'row-odd' : ''} ${renderRowClassName} ant-table-row-level-${indent}`;
          }}
          expandable={{
            onExpand: handleRowExpand,
            expandedRowKeys: expandedRowKeys,
          }}
          onChange={handleTableChange}
          indentSize={indentSize}
          bordered={bordered}
        ></Table>
        {_pagination && (
          <Pagination
            size="small"
            className={`Pagination-${uuid}`}
            current={pageCom}
            pageSize={pageSize}
            total={total}
            showSizeChanger={true}
            showQuickJumper={PaginationType || simplePagination ? false : true}
            onChange={handlePageChange}
            simple={simplePagination}
            itemRender={itemRender}
            rootClassName={PaginationType ? 'simple-pagination' : 'normal-pagination'}
            showTotal={(total) => renderTotalNumber(total)}
          />
        )}

        {contextMenuList.length > 0 && (
          <RightMenu //表格行数据
            tableData={flattenFinalData}
            rowKey={rowKey}
            key={contextMenuRefKey}
            dom={contextMenuRef} //右击的父类dom  一般是table
            menuArr={contextMenuList}
            stopPropagation={spaceMenuList.length > 0}
            onContextMenuBlur={contextMenu?.onContextMenuBlur}
            onContextMenuFocus={contextMenu?.onContextMenuFocus}
            ref={insideRightMenuRef}
          />
        )}
        {spaceMenuList.length > 0 && (
          <RightMenu //表格空白区域
            dom={spaceContextMenuRef}
            menuArr={spaceMenuList}
            ref={outsideRightMenuRef}
            onContextMenuBlur={contextMenu?.onContextMenuBlur}
            onContextMenuFocus={contextMenu?.onContextMenuFocus}
          />
        )}

        <div id={handleId} className={'react-resizable-handle manual-resizable-handle'} />
        <div ref={clearBugDivRef}></div>
      </div>
    </>
  );
};

export default DndTable;
