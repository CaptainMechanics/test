import { CalculatorOutlined } from '@ant-design/icons';
import { Alert, Button, Descriptions, InputNumber, Modal, Select, Space } from 'antd';
import { useState } from 'react';
import {
  DEFAULT_WEIGHT_UNIT,
  WEIGHT_UNITS,
  toMilligrams,
  milligramsToDecimal,
} from '../../../shared/weight.mjs';
import type { WeightUnit } from '../../../shared/weight.mjs';

export function WeightConversionPanel() {
  const [amount, setAmount] = useState<string | null>('1');
  const [unit, setUnit] = useState<WeightUnit>(DEFAULT_WEIGHT_UNIT);
  let mg: number | null = null;
  let error = '';
  try {
    if (amount !== null) mg = toMilligrams(amount, unit);
  } catch (cause) {
    error = (cause as Error).message;
  }
  return (
    <>
      <p>直接输入重量，可在吨、Kg、斤、克之间换算。</p>
      <Space.Compact style={{ width: '100%', marginBottom: 16 }}>
        <InputNumber
          aria-label="换算重量"
          stringMode
          min="0"
          controls={false}
          value={amount}
          onChange={(value) => setAmount(value === null ? null : String(value))}
          style={{ width: '65%' }}
        />
        <Select<WeightUnit>
          aria-label="换算单位"
          value={unit}
          onChange={setUnit}
          options={WEIGHT_UNITS}
          style={{ width: '35%' }}
        />
      </Space.Compact>
      {error && <Alert type="warning" message={error} />}
      <Descriptions
        column={1}
        bordered
        size="small"
        items={WEIGHT_UNITS.map((item) => ({
          key: item.value,
          label: item.label,
          children: mg === null ? '—' : milligramsToDecimal(mg, item.value),
        }))}
      />
      <p style={{ color: '#718096', marginTop: 12 }}>
        1 吨 = 1000 kg；1 kg = 2 斤 = 1000 克（斤按市斤计算）。
      </p>
    </>
  );
}

export default function WeightConverter() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="text" icon={<CalculatorOutlined />} onClick={() => setOpen(true)}>
        重量换算
      </Button>
      <Modal
        title="白糖仓储 · 重量换算"
        open={open}
        onCancel={() => setOpen(false)}
        footer={<Button onClick={() => setOpen(false)}>关闭</Button>}
        width={480}
      >
        <WeightConversionPanel />
      </Modal>
    </>
  );
}
