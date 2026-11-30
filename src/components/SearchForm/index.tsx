import { Button, Col, Row } from 'antd';
import dayjs from 'dayjs';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, Ref } from 'react';
import InlineSearchItem from './InlineSearchItem';
import type { SearchButtons, SearchField, SearchFormRef, SearchValues } from './types';
import './style.less';

export type {
  SearchButtons,
  SearchField,
  SearchFieldContext,
  SearchFieldType,
  SearchOption,
  SearchValues,
} from './types';
export type { SearchFormRef } from './types';

export interface SearchFormProps {
  /** 新名称。list 是原 InlineSearch 的 schema 属性，保留以便迁移。 */
  fields?: SearchField[];
  list?: Array<SearchField | SearchField[]>;
  onSearch: (values: SearchValues) => void;
  onClear?: () => void;
  onChange?: (values: SearchValues, changedKey?: string) => void;
  values?: SearchValues;
  defaultValue?: SearchValues;
  immediateSearch?: boolean;
  searchAfterClear?: boolean;
  showDot?: boolean;
  showOperationBtn?: boolean;
  span?: string | number;
  columns?: number;
  showButtons?: boolean;
  buttons?: SearchButtons;
  customeBtnData?: { sText?: ReactNode; cText?: ReactNode; sIcon?: ReactNode; cIcon?: ReactNode };
  expandable?: boolean;
  defaultExpanded?: boolean;
  collapsedCount?: number;
  isExpanded?: boolean;
  isExpand?: boolean;
  onExpandChange?: (expanded: boolean) => void;
  onMeasure?: (height: number) => void;
  /** 兼容旧组件以 _ref 传递的命令式 API。新代码优先使用 React ref。 */
  _ref?: Ref<SearchFormRef>;
  className?: string;
  children?: ReactNode;
}

function getInitialValues(fields: SearchField[], defaults?: SearchValues): SearchValues {
  const values = { ...(defaults ?? {}) };
  for (const field of fields) {
    if (field.defaultValue !== undefined && values[field.key] === undefined)
      values[field.key] = field.defaultValue;
    values[field.key] = normalizeFieldValue(field, values[field.key]);
  }
  return values;
}

function normalizeFieldValue(field: SearchField, value: unknown) {
  if (value == null || value === '') return value;
  if (['datePicker', 'datePicker_hourRange'].includes(field.type))
    return dayjs(value as string | number | Date);
  if (['RangePicker', 'RangePicker_ymd'].includes(field.type) && Array.isArray(value)) {
    return value.map((part) =>
      part == null || part === '' ? null : dayjs(part as string | number | Date),
    );
  }
  return value;
}

const SearchForm = forwardRef<SearchFormRef, SearchFormProps>(
  function SearchForm(props, forwardedRef) {
    const {
      fields: fieldsProp,
      list,
      onSearch,
      onClear,
      onChange,
      values: controlledValues,
      defaultValue,
      immediateSearch = false,
      searchAfterClear = true,
      showDot = false,
      showOperationBtn = true,
      span = 16,
      columns = 4,
      showButtons = true,
      buttons,
      customeBtnData,
      expandable = false,
      defaultExpanded,
      collapsedCount = 4,
      isExpanded,
      isExpand,
      onExpandChange,
      onMeasure,
      _ref,
      className,
      children,
    } = props;
    const fields = fieldsProp ?? ((list ?? []).flat(Infinity) as SearchField[]);
    const baseline = useMemo(() => getInitialValues(fields, defaultValue), [fields, defaultValue]);
    const [currentValues, setCurrentValues] = useState<SearchValues>(() => ({
      ...baseline,
      ...(controlledValues ?? {}),
    }));
    const [expanded, setExpanded] = useState(defaultExpanded ?? isExpand ?? false);
    const rootRef = useRef<HTMLDivElement>(null);
    const valueRef = useRef(currentValues);
    valueRef.current = currentValues;

    useEffect(() => {
      if (controlledValues) {
        const next = { ...getInitialValues(fields, defaultValue), ...controlledValues };
        for (const field of fields) next[field.key] = normalizeFieldValue(field, next[field.key]);
        valueRef.current = next;
        setCurrentValues(next);
      }
    }, [controlledValues, fields, defaultValue]);

    useEffect(() => {
      if (!onMeasure || !rootRef.current) return;
      const element = rootRef.current;
      const measure = () => onMeasure(element.offsetHeight);
      measure();
      const observer =
        typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
      observer?.observe(element);
      return () => observer?.disconnect();
    }, [onMeasure, expanded, fields.length]);

    const search = (next = valueRef.current) => onSearch({ ...next });
    const setValues = (next: SearchValues) => {
      const merged = { ...valueRef.current, ...next };
      valueRef.current = merged;
      setCurrentValues(merged);
    };
    const clearField = (key: string) => setValues({ [key]: undefined });
    const clear = () => {
      const next = { ...baseline };
      for (const field of fields) {
        if (field.resetToDefault || field.defaultValue !== undefined) {
          next[field.key] = baseline[field.key];
        } else if (field.allowClear === false) {
          next[field.key] = valueRef.current[field.key];
        } else {
          next[field.key] = undefined;
        }
      }
      valueRef.current = next;
      setCurrentValues(next);
      onClear?.();
      if (searchAfterClear) search(next);
    };
    const api: SearchFormRef = {
      search: () => search(),
      clear,
      handleSearch: () => search(),
      handleClear: clear,
      setValue: setValues,
      setValues,
      getValues: () => ({ ...valueRef.current }),
      clearField,
    };
    useImperativeHandle(forwardedRef, () => api);
    useImperativeHandle(_ref, () => api);

    const handleFieldChange = (field: SearchField, value: unknown) => {
      const next = { ...valueRef.current, [field.key]: value };
      valueRef.current = next;
      setCurrentValues(next);
      onChange?.(next, field.key);
      if (
        immediateSearch &&
        (value == null ||
          value === '' ||
          (Array.isArray(value) && value.length === 0) ||
          !['input', 'area'].includes(field.type))
      )
        search(next);
    };

    const visibleFields =
      expandable && !expanded ? fields.slice(0, Math.max(1, collapsedCount)) : fields;
    const buttonText = buttons ?? {
      searchText: customeBtnData?.sText ?? '查询',
      clearText: customeBtnData?.cText ?? '清空',
      searchIcon: customeBtnData?.sIcon,
      clearIcon: customeBtnData?.cIcon,
    };
    const gap = typeof span === 'number' ? `${span}px` : span;

    return (
      <div
        ref={rootRef}
        className={`search-form ${className ?? ''}`}
        style={{ '--search-form-gap': gap } as CSSProperties}
      >
        <Row gutter={[16, 12]} className="search-form-fields">
          {visibleFields.map((field) => {
            const colSpan = Math.max(
              1,
              Math.min(24, field.col ?? Math.floor(24 / Math.max(1, columns))),
            );
            return (
              <Col key={field.key} xs={24} sm={12} md={colSpan} className="search-form-column">
                <InlineSearchItem
                  field={field}
                  value={currentValues[field.key]}
                  values={currentValues}
                  showDot={showDot}
                  onChange={(value) => handleFieldChange(field, value)}
                  onClear={() => clearField(field.key)}
                />
              </Col>
            );
          })}
          {children && <Col span={24}>{children}</Col>}
        </Row>
        {showOperationBtn && showButtons && (
          <div className="search-form-actions">
            <Button onClick={clear} icon={buttonText.clearIcon}>
              {buttonText.clearText}
            </Button>
            <Button type="primary" onClick={() => search()} icon={buttonText.searchIcon}>
              {buttonText.searchText}
            </Button>
            {expandable && fields.length > collapsedCount && (
              <Button
                type="link"
                onClick={() => {
                  const next = !expanded;
                  setExpanded(next);
                  onExpandChange?.(next);
                }}
              >
                {expanded ? '收起' : '展开'}
              </Button>
            )}
          </div>
        )}
      </div>
    );
  },
);

export default SearchForm;
