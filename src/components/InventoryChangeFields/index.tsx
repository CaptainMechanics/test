import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Form, Input, InputNumber, Select } from 'antd';
import type { InventoryBrand, InventoryChangeEntry } from '@/services/inventory';
import {
  DEFAULT_WEIGHT_UNIT,
  WEIGHT_UNITS,
  formatWeight,
  sumMilligrams,
  toMilligrams,
  type WeightUnit,
} from '../../../shared/weight.mjs';
import './index.less';

export default function InventoryChangeFields({
  brands,
  allowMultiple = true,
  checkStock = true,
}: {
  brands: InventoryBrand[];
  allowMultiple?: boolean;
  checkStock?: boolean;
}) {
  const form = Form.useFormInstance();
  const unit = (Form.useWatch('unit', form) || DEFAULT_WEIGHT_UNIT) as WeightUnit;
  const entries = Form.useWatch('entries', form) as InventoryChangeEntry[] | undefined;
  const brandName = Form.useWatch('brand', form);
  const direction = Form.useWatch('type', form);
  const stockMg = brands.find((brand) => brand.name === brandName)?.stockMg;
  let total: bigint | null = null;
  try {
    if (
      entries?.length &&
      entries.every((entry) => entry?.quantity != null && entry.quantity !== '')
    ) {
      total = sumMilligrams(entries.map((entry) => toMilligrams(entry.quantity!, unit)));
    }
  } catch {
    // Each quantity field shows its own validation message.
  }
  const exceedsStock =
    checkStock &&
    direction === 'decrease' &&
    stockMg != null &&
    total !== null &&
    total > BigInt(stockMg);

  return (
    <div className="inventory-change-fields">
      <Form.Item
        name="unit"
        label={allowMultiple ? '重量单位（适用于以下所有行）' : '重量单位'}
        rules={[{ required: true, message: '请选择重量单位' }]}
      >
        <Select<WeightUnit> size="large" options={WEIGHT_UNITS} />
      </Form.Item>
      <Form.List
        name="entries"
        rules={[
          {
            validator: async (_, values: InventoryChangeEntry[] | undefined) => {
              if (!values?.length) throw new Error('请至少添加一行数量和备注');
              const currentUnit = form.getFieldValue('unit') || DEFAULT_WEIGHT_UNIT;
              let amount: bigint;
              try {
                amount = sumMilligrams(
                  values.map((entry) => toMilligrams(entry?.quantity ?? '', currentUnit)),
                );
              } catch {
                return; // Invalid quantities are reported on their own rows.
              }
              if (amount > BigInt(Number.MAX_SAFE_INTEGER))
                throw new Error('本次合计重量超出可记录范围');
              const currentBrand = brands.find(
                (brand) => brand.name === form.getFieldValue('brand'),
              );
              if (
                checkStock &&
                form.getFieldValue('type') === 'decrease' &&
                currentBrand?.stockMg != null &&
                amount > BigInt(currentBrand.stockMg)
              ) {
                throw new Error(
                  `本次出库合计超过当前库存 ${formatWeight(currentBrand.stockMg, currentUnit)}`,
                );
              }
            },
          },
        ]}
      >
        {(fields, { add, remove }, { errors }) => (
          <>
            <div className="inventory-change-fields__header" aria-hidden="true">
              <span>数量（{WEIGHT_UNITS.find((item) => item.value === unit)?.symbol}）</span>
              <span>备注（选填）</span>
              <span />
            </div>
            <div className="inventory-change-fields__rows">
              {fields.map(({ key, name, ...restField }, index) => (
                <div className="inventory-change-fields__row" key={key}>
                  <Form.Item
                    {...restField}
                    name={[name, 'quantity']}
                    dependencies={['unit']}
                    rules={[
                      { required: true, message: '请输入数量' },
                      {
                        validator: async (_, value) => {
                          if (value === undefined || value === null || value === '') return;
                          if (toMilligrams(value, form.getFieldValue('unit')) === 0)
                            throw new Error('数量必须大于 0');
                        },
                      },
                    ]}
                  >
                    <InputNumber
                      aria-label={`第 ${index + 1} 行数量`}
                      stringMode
                      size="large"
                      min="0"
                      controls={false}
                      step="0.001"
                      placeholder="输入数量"
                      style={{ width: '100%' }}
                    />
                  </Form.Item>
                  <Form.Item
                    {...restField}
                    name={[name, 'note']}
                    rules={[{ max: 80, message: '备注最多 80 个字符' }]}
                  >
                    <Input
                      aria-label={`第 ${index + 1} 行备注`}
                      size="large"
                      maxLength={80}
                      placeholder="例如：到货、门店出库"
                    />
                  </Form.Item>
                  <Button
                    aria-label={`删除第 ${index + 1} 行`}
                    type="text"
                    danger
                    size="large"
                    icon={<DeleteOutlined />}
                    disabled={fields.length <= 1}
                    onClick={() => remove(name)}
                  />
                </div>
              ))}
            </div>
            {allowMultiple && (
              <Button
                block
                type="dashed"
                icon={<PlusOutlined />}
                onClick={() => add({ quantity: undefined, note: '' })}
              >
                添加一行
              </Button>
            )}
            <Form.ErrorList errors={errors} />
          </>
        )}
      </Form.List>
      <p
        className={`inventory-change-fields__total${exceedsStock ? ' inventory-change-fields__total--error' : ''}`}
        aria-live="polite"
      >
        本次合计：{total === null ? '填写各行数量后显示' : formatWeight(total, unit)}
        {stockMg != null && `；当前库存：${formatWeight(stockMg, unit)}`}
        {exceedsStock && '；出库合计已超过当前库存'}
      </p>
    </div>
  );
}
