import { useEffect, useRef, useState } from 'react';
import { Input, Select } from 'antd';
import { get, set } from 'lodash';
import { clearEmoji } from '@/utils';
import TimeInput from './timeInput';
import { CELL_EDIT_SELECT, CELL_EDIT_TIMEPICKER } from './cellEditType';

// 延续列配置和回调协议，移除旧播出方式、节目状态及业务缓存判断。
export function EditableCell({
  editable,
  children,
  dataIndex,
  record,
  editType,
  selectionList = [],
  rowKey,
  handleCellEditChange,
  handleCellClick,
  onSaveError = () => false,
  onSetNeedClearBug = () => {},
  notRequired,
  noEmoji,
  blurCounts,
  inputMaxLength = 128,
  ...rest
}: any) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<unknown>();
  const inputRef = useRef<any>(null);
  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);
  useEffect(() => {
    if (blurCounts) inputRef.current?.blur();
  }, [blurCounts]);
  const close = () => {
    setEditing(false);
    handleCellClick?.(false);
  };
  const save = (next = value) => {
    if (!notRequired && (next === '' || next === undefined || next === null)) {
      onSaveError(dataIndex, 'null');
      return;
    }
    const updated = { ...record };
    set(updated, dataIndex, next);
    handleCellEditChange?.(next, updated, dataIndex);
    close();
  };
  const start = () => {
    if (!editable) return;
    setValue(get(record, dataIndex));
    onSetNeedClearBug(true);
    handleCellClick?.(true);
    setEditing(true);
  };
  return (
    <div>
      {editing ? (
        <div onMouseDown={(event) => event.stopPropagation()}>
          {editType === CELL_EDIT_SELECT ? (
            <Select
              ref={inputRef}
              style={{ width: '100%' }}
              value={value}
              options={selectionList}
              onChange={(next) => {
                setValue(next);
                save(next);
              }}
              onBlur={() => close()}
              defaultOpen
            />
          ) : editType === CELL_EDIT_TIMEPICKER ? (
            <TimeInput
              ref={inputRef}
              value={String(value ?? '')}
              onChange={setValue}
              onBlur={() => save()}
            />
          ) : (
            <Input
              ref={inputRef}
              value={String(value ?? '')}
              maxLength={inputMaxLength}
              onChange={(event) =>
                setValue(noEmoji ? clearEmoji(event.target.value) : event.target.value)
              }
              onBlur={() => save()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') save();
                if (event.key === 'Escape') close();
              }}
            />
          )}
        </div>
      ) : (
        <div className="editable-cell-value-wrap" onDoubleClick={start}>
          {children}
        </div>
      )}
    </div>
  );
}
