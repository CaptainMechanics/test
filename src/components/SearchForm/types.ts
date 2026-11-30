import type { Dayjs } from 'dayjs';
import type { ReactNode } from 'react';

export type SearchFieldValue = unknown;
export type SearchValues = Record<string, SearchFieldValue>;

export type SearchFieldType =
  | 'input'
  | 'area'
  | 'select'
  | 'searchSelect'
  | 'searchSelectMultiple'
  | 'datePicker'
  | 'datePicker_hourRange'
  | 'RangePicker'
  | 'RangePicker_ymd'
  | 'treeSelect'
  | 'radio'
  | 'checked'
  | 'cascader'
  | 'cascader_activeParent'
  | 'custom';

export interface SearchOption {
  label?: ReactNode;
  name?: string;
  value: string | number;
  disabled?: boolean;
  children?: SearchOption[];
  [key: string]: unknown;
}

export interface SearchFieldContext {
  field: SearchField;
  value: SearchFieldValue;
  onChange: (value: SearchFieldValue) => void;
  clear: () => void;
}

/**
 * 字段配置。key/type/title/list/col 对齐原 InlineSearch 配置，
 * options/render 是新工程推荐的选项数据和特殊组件入口。
 */
export interface SearchField {
  key: string;
  type: SearchFieldType;
  title?: ReactNode;
  label?: ReactNode;
  placeholder?: string;
  list?: SearchOption[];
  options?: SearchOption[];
  defaultValue?: SearchFieldValue;
  allowClear?: boolean;
  resetToDefault?: boolean;
  disabled?: boolean;
  required?: boolean;
  width?: number | string;
  col?: number;
  prefix?: ReactNode;
  suffix?: ReactNode;
  count?: number | { max?: number; show?: boolean };
  mode?: 'multiple' | 'tags';
  itemDisabled?: boolean;
  showTime?: boolean;
  format?: string;
  changeOnSelect?: boolean;
  fieldNames?: { label?: string; value?: string; children?: string };
  disabledDate?: (date: Dayjs) => boolean;
  /** 用于 userSelect/deptSelect/channel/secretSelect 等新项目自定义字段。 */
  render?: (context: SearchFieldContext) => ReactNode;
  className?: string;
  [key: string]: unknown;
}

export interface SearchFormRef {
  search: () => void;
  clear: () => void;
  handleSearch: () => void;
  handleClear: () => void;
  setValue: (values: SearchValues) => void;
  setValues: (values: SearchValues) => void;
  getValues: () => SearchValues;
  clearField: (key: string) => void;
}

export interface SearchButtons {
  searchText?: ReactNode;
  clearText?: ReactNode;
  searchIcon?: ReactNode;
  clearIcon?: ReactNode;
}
