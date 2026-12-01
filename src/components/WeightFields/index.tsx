import { Form, InputNumber, Select } from 'antd';
import {
  DEFAULT_WEIGHT_UNIT,
  WEIGHT_UNITS,
  toMilligrams,
  formatWeight,
} from '../../../shared/weight.mjs';
import type { WeightUnit } from '../../../shared/weight.mjs';
import './index.less';

export default function WeightFields({
  name = 'quantity',
  label = '变动重量',
  allowZero = false,
}: {
  name?: string;
  label?: string;
  allowZero?: boolean;
}) {
  const form = Form.useFormInstance();
  const unit = (Form.useWatch('unit', form) || DEFAULT_WEIGHT_UNIT) as WeightUnit;
  const quantity = Form.useWatch(name, form) as string | number | undefined;
  let preview = '输入重量后自动换算，默认单位为吨';
  try {
    if (quantity !== undefined && quantity !== null && quantity !== '') {
      const mg = toMilligrams(quantity, unit);
      preview = `折合 ${formatWeight(mg)} · ${formatWeight(mg, 'kg')} · ${formatWeight(mg, 'jin')}`;
    }
  } catch (error) {
    preview = (error as Error).message;
  }
  return (
    <>
      <div className="weight-fields">
        <Form.Item
          name={name}
          label={label}
          dependencies={['unit']}
          rules={[
            { required: true, message: '请输入重量' },
            {
              validator: (_, value) => {
                if (value === undefined || value === null || value === '') return Promise.resolve();
                try {
                  const mg = toMilligrams(value, unit);
                  if (!allowZero && mg === 0) throw new Error('重量必须大于 0');
                  return Promise.resolve();
                } catch (error) {
                  return Promise.reject(error);
                }
              },
            },
          ]}
        >
          <InputNumber
            stringMode
            size="large"
            min="0"
            controls={false}
            step="0.001"
            placeholder="请输入重量"
            style={{ width: '100%' }}
          />
        </Form.Item>
        <Form.Item name="unit" label="重量单位" rules={[{ required: true }]}>
          <Select<WeightUnit>
            size="large"
            options={WEIGHT_UNITS.map(({ value, label: text }) => ({ value, label: text }))}
          />
        </Form.Item>
      </div>
      <p className="weight-fields__preview" aria-live="polite">
        {preview}
      </p>
    </>
  );
}
