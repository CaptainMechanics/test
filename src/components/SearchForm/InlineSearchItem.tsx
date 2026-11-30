import { Cascader, Checkbox, DatePicker, Input, Radio, Select, TreeSelect } from 'antd';
import dayjs from 'dayjs';
import type { CSSProperties, ReactNode } from 'react';
import type { SearchField, SearchOption, SearchValues } from './types';

const { RangePicker } = DatePicker;

function normalizeOption(option: SearchOption) {
  return {
    ...option,
    label: option.label ?? option.name ?? String(option.value),
  };
}

function toDateValue(value: unknown) {
  if (!value) return undefined;
  if (Array.isArray(value)) {
    return value.map((item) => (item ? dayjs(item as string | number | Date) : null));
  }
  return dayjs(value as string | number | Date);
}

interface Props {
  field: SearchField;
  value: unknown;
  values: SearchValues;
  showDot?: boolean;
  onChange: (value: unknown) => void;
  onClear: () => void;
}

export default function InlineSearchItem({
  field,
  value,
  values,
  showDot = false,
  onChange,
  onClear,
}: Props) {
  const options = (field.options ?? field.list ?? []).map(normalizeOption);
  const common = {
    disabled: field.disabled,
    placeholder: field.placeholder,
    id: `search-${field.key}`,
    style: { width: field.width ?? '100%' } as CSSProperties,
  };
  let control: ReactNode;

  if (field.render) {
    control = field.render({ field, value, onChange, clear: onClear });
  } else {
    switch (field.type) {
      case 'input':
        control = (
          <Input
            {...common}
            allowClear={field.allowClear !== false}
            value={value as string | undefined}
            onChange={(event) => onChange(event.target.value)}
          />
        );
        break;
      case 'area':
        control = (
          <Input.TextArea
            {...common}
            value={value as string | undefined}
            count={field.count as never}
            allowClear={field.allowClear !== false}
            onChange={(event) => onChange(event.target.value)}
            autoSize={{ minRows: 2, maxRows: 5 }}
          />
        );
        break;
      case 'select':
      case 'searchSelect':
      case 'searchSelectMultiple': {
        const multiple =
          field.type === 'searchSelectMultiple' ||
          field.mode === 'multiple' ||
          field.mode === 'tags';
        control = (
          <Select
            {...common}
            value={value as never}
            options={options}
            mode={multiple ? (field.mode ?? 'multiple') : undefined}
            showSearch={field.type !== 'select' || undefined}
            allowClear={field.allowClear !== false}
            optionFilterProp="label"
            onChange={onChange}
          />
        );
        break;
      }
      case 'datePicker':
      case 'datePicker_hourRange':
        control = (
          <DatePicker
            {...common}
            value={toDateValue(value) as never}
            format={field.format ?? 'YYYY-MM-DD'}
            showTime={field.showTime}
            allowClear={field.allowClear !== false}
            disabledDate={field.disabledDate}
            onChange={(date) => onChange(date ?? undefined)}
          />
        );
        break;
      case 'RangePicker':
      case 'RangePicker_ymd':
        control = (
          <RangePicker
            {...common}
            placeholder={field.placeholder ? [field.placeholder, field.placeholder] : undefined}
            value={toDateValue(value) as never}
            format={field.format ?? 'YYYY-MM-DD'}
            showTime={field.showTime}
            allowClear={field.allowClear !== false}
            onChange={(dates) => onChange(dates ?? undefined)}
          />
        );
        break;
      case 'treeSelect':
        control = (
          <TreeSelect
            {...common}
            value={value as never}
            treeData={options.map((option) => ({ ...option, title: option.label }))}
            treeDefaultExpandAll
            allowClear={field.allowClear !== false}
            onChange={onChange}
          />
        );
        break;
      case 'radio':
        control = (
          <Radio.Group
            {...common}
            value={value as never}
            onChange={(event) => onChange(event.target.value)}
          >
            {options.map((option) => (
              <Radio
                key={String(option.value)}
                value={option.value}
                disabled={option.disabled || (field.itemDisabled && value !== option.value)}
              >
                {option.label}
              </Radio>
            ))}
          </Radio.Group>
        );
        break;
      case 'checked':
        control = (
          <Checkbox.Group
            {...common}
            value={value as never}
            options={options.map((option) => ({
              label: option.label,
              value: option.value,
              disabled: option.disabled || (field.itemDisabled && value !== option.value),
            }))}
            onChange={onChange}
          />
        );
        break;
      case 'cascader':
      case 'cascader_activeParent':
        control = (
          <Cascader
            {...common}
            value={value as never}
            options={options}
            fieldNames={field.fieldNames as never}
            changeOnSelect={field.type === 'cascader_activeParent' || field.changeOnSelect}
            expandTrigger="hover"
            allowClear={field.allowClear !== false}
            onChange={(next) => onChange(next ?? undefined)}
          />
        );
        break;
      case 'custom':
        control = (
          <span className="search-form-custom-placeholder">
            请为“{String(field.title ?? field.key)}”提供 render
          </span>
        );
        break;
      default:
        control = (
          <Input
            {...common}
            value={String(values[field.key] ?? '')}
            onChange={(event) => onChange(event.target.value)}
          />
        );
    }
  }

  return (
    <div className={`search-form-field ${field.className ?? ''}`} data-field-name={field.key}>
      {(field.title ?? field.label) != null && (
        <label className="search-form-label" htmlFor={`search-${field.key}`}>
          {field.required && (
            <span className="search-form-required" aria-hidden="true">
              *
            </span>
          )}
          {field.title ?? field.label}
          {showDot ? '：' : ''}
        </label>
      )}
      <div className="search-form-control">
        {field.prefix}
        {control}
        {field.suffix}
      </div>
    </div>
  );
}
