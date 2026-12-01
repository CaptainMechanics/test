import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  Modal,
  Radio,
  Row,
  Select,
  Table,
  Tag,
} from 'antd';
import type { TableColumnsType } from 'antd';
import { useMemo, useState } from 'react';
import BusinessDateNotice from '@/components/BusinessDateNotice';
import InventoryChangeFields from '@/components/InventoryChangeFields';
import {
  DEFAULT_WEIGHT_UNIT,
  milligramsToDecimal,
  formatWeight,
  sumMilligrams,
  WEIGHT_UNITS,
} from '../../../shared/weight.mjs';
import {
  registerInventoryChanges,
  editInventoryRecord,
  useInventoryData,
  type InventoryDirection,
  type InventoryRecord,
  type InventoryChangeFormValues,
} from '@/services/inventory';
import './index.less';

function MetricCard({
  label,
  value,
  suffix,
  icon,
  tone,
}: {
  label: string;
  value: number | string | null;
  suffix: string;
  icon: React.ReactNode;
  tone: 'blue' | 'green' | 'red';
}) {
  return (
    <Card className="inventory-metric" bordered={false}>
      <div className="inventory-metric__top">
        <span>{label}</span>
        <span className={`inventory-metric__icon inventory-metric__icon--${tone}`}>{icon}</span>
      </div>
      <div className="inventory-metric__value">
        {value === null ? '—' : typeof value === 'number' ? value.toLocaleString() : value}
        <small>{suffix}</small>
      </div>
    </Card>
  );
}

export default function InventoryRecordsPage() {
  const [form] = Form.useForm<InventoryChangeFormValues>();
  const { message } = App.useApp();
  const { data, loading, error } = useInventoryData();
  const records = data.records;
  const brands = data.brands.map((brand) => brand.name);
  const availableBrands = data.brands
    .filter((brand) => brand.stockMg !== null)
    .map((brand) => brand.name);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<InventoryRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [brandFilter, setBrandFilter] = useState<string>();
  const [typeFilter, setTypeFilter] = useState<InventoryDirection>();

  const visibleRecords = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    return records.filter((record) => {
      const matchesKeyword =
        !query ||
        record.brand.toLowerCase().includes(query) ||
        record.note.toLowerCase().includes(query);
      return (
        matchesKeyword &&
        (!brandFilter || record.brand === brandFilter) &&
        (!typeFilter || record.type === typeFilter)
      );
    });
  }, [records, keyword, brandFilter, typeFilter]);

  const currentMonthRecords = data.clock.currentMonth
    ? records.filter((record) => record.createdAt.startsWith(`${data.clock.currentMonth}-`))
    : [];
  const todayRecords = data.clock.currentDate
    ? records.filter((record) => record.createdAt.startsWith(`${data.clock.currentDate} `))
    : [];
  const monthIncrease = sumMilligrams(
    currentMonthRecords
      .filter((record) => record.type === 'increase')
      .map((record) => record.weightMg),
  );
  const monthDecrease = sumMilligrams(
    currentMonthRecords
      .filter((record) => record.type === 'decrease')
      .map((record) => record.weightMg),
  );

  const columns: TableColumnsType<InventoryRecord> = [
    {
      title: '变动时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 190,
      render: (value: string) => <span className="inventory-table__time">{value}</span>,
    },
    {
      title: '品牌名称',
      dataIndex: 'brand',
      key: 'brand',
      width: 150,
      render: (value: string) => <span className="inventory-table__brand">{value}</span>,
    },
    {
      title: '变动类型',
      dataIndex: 'type',
      key: 'type',
      width: 140,
      render: (value: InventoryDirection) => (
        <Tag
          className={`inventory-type inventory-type--${value}`}
          icon={value === 'increase' ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
        >
          {value === 'increase' ? '增加库存' : '减少库存'}
        </Tag>
      ),
    },
    {
      title: '变动重量（吨）',
      dataIndex: 'quantity',
      key: 'quantity',
      width: 210,
      align: 'right',
      render: (value: number, record) => (
        <span className={`inventory-table__quantity inventory-table__quantity--${record.type}`}>
          {record.type === 'increase' ? '+' : '−'}
          {record.weightMg === null ? `原值 ${value}（单位待确认）` : formatWeight(record.weightMg)}
          {record.enteredUnit && record.enteredUnit !== DEFAULT_WEIGHT_UNIT && (
            <small style={{ display: 'block' }}>
              原录入：{record.enteredQuantity}{' '}
              {WEIGHT_UNITS.find((unit) => unit.value === record.enteredUnit)?.symbol}
            </small>
          )}
        </span>
      ),
    },
    { title: '操作人', dataIndex: 'operator', key: 'operator', width: 140 },
    {
      title: '备注',
      dataIndex: 'note',
      key: 'note',
      render: (value: string) => <span className="inventory-table__note">{value || '—'}</span>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      fixed: 'right',
      render: (_, record) => (
        <Button
          type="link"
          icon={<EditOutlined />}
          disabled={loading || !!error || !data.clock.synchronized || record.weightMg === null}
          onClick={() => openEditModal(record)}
        >
          编辑
        </Button>
      ),
    },
  ];

  const openModal = () => {
    setEditingRecord(null);
    form.resetFields();
    form.setFieldsValue({
      type: 'increase',
      unit: DEFAULT_WEIGHT_UNIT,
      brand: undefined,
      entries: [{ quantity: undefined, note: '' }],
    });
    setModalOpen(true);
  };

  const openEditModal = (record: InventoryRecord) => {
    if (record.weightMg === null) return;
    const unit = record.enteredUnit || DEFAULT_WEIGHT_UNIT;
    form.resetFields();
    form.setFieldsValue({
      brand: record.brand,
      type: record.type,
      unit,
      entries: [
        {
          quantity: record.enteredQuantity || milligramsToDecimal(record.weightMg, unit),
          note: record.note,
        },
      ],
    });
    setEditingRecord(record);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    form.resetFields();
  };

  const submitChange = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const values = await form.validateFields();
      const result = editingRecord
        ? await editInventoryRecord({
            id: editingRecord.id,
            brand: values.brand,
            type: values.type,
            unit: values.unit,
            quantity: values.entries[0].quantity!,
            note: values.entries[0].note,
          })
        : await registerInventoryChanges(values);
      if (!result.ok) {
        message.error(result.message);
        return;
      }
      closeModal();
      if (editingRecord) {
        message.success('变动记录已修改，库存已按差额更新，原登记时间保持不变');
        return;
      }
      message.success(
        result.createdAt
          ? `已登记 ${values.entries.length} 条库存变动，登记日期：${result.createdAt.slice(0, 10)}（北京时间）`
          : `已登记 ${values.entries.length} 条库存变动`,
      );
    } catch {
      // Form fields display validation errors and preserve the current entries.
    } finally {
      setSubmitting(false);
    }
  };

  const resetFilters = () => {
    setKeyword('');
    setBrandFilter(undefined);
    setTypeFilter(undefined);
  };

  return (
    <div className="inventory-records-page">
      <main className="inventory-records-content">
        <div className="inventory-page-heading">
          <div>
            <div className="inventory-page-heading__eyebrow">INVENTORY · ACTIVITY</div>
            <h1>库存变动记录</h1>
            <p>默认以吨录入和显示，支持公斤、斤、克；可一次登记多行数量和备注。</p>
          </div>
          <Button
            type="primary"
            size="large"
            icon={<PlusOutlined />}
            onClick={openModal}
            disabled={loading || !!error || !data.clock.synchronized}
          >
            登记库存变动
          </Button>
        </div>

        {error && (
          <Alert showIcon type="error" message="无法连接本地数据服务" description={error} />
        )}
        <BusinessDateNotice clock={data.clock} />
        {records.some((record) => record.weightMg === null) && (
          <Alert
            type="warning"
            showIcon
            message="存在旧记录的重量单位待确认"
            description="请先在品牌管理中确认原单位；本月重量暂只统计已确认记录。"
          />
        )}

        <Row gutter={[16, 16]} className="inventory-metrics-row">
          <Col xs={24} sm={8}>
            <MetricCard
              label="今日变动记录"
              value={data.clock.currentDate ? todayRecords.length : null}
              suffix="条"
              tone="blue"
              icon={<SwapOutlined />}
            />
          </Col>
          <Col xs={24} sm={8}>
            <MetricCard
              label="本月入库重量"
              value={data.clock.currentMonth ? formatWeight(monthIncrease) : null}
              suffix=""
              tone="green"
              icon={<ArrowUpOutlined />}
            />
          </Col>
          <Col xs={24} sm={8}>
            <MetricCard
              label="本月出库重量"
              value={data.clock.currentMonth ? formatWeight(monthDecrease) : null}
              suffix=""
              tone="red"
              icon={<ArrowDownOutlined />}
            />
          </Col>
        </Row>

        <Card className="inventory-records-card" bordered={false}>
          <div className="inventory-records-card__heading">
            <div>
              <h2>变动明细</h2>
              <span>共 {visibleRecords.length} 条记录</span>
            </div>
          </div>
          <div className="inventory-filters">
            <Input
              allowClear
              className="inventory-filters__search"
              placeholder="搜索品牌或备注"
              prefix={<SearchOutlined />}
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
            <Select
              allowClear
              showSearch={{ optionFilterProp: 'label' }}
              placeholder="全部品牌"
              notFoundContent="未找到匹配的品牌"
              value={brandFilter}
              onChange={setBrandFilter}
              options={brands.map((brand) => ({ label: brand, value: brand }))}
            />
            <Select
              allowClear
              placeholder="全部类型"
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                { label: '增加库存', value: 'increase' },
                { label: '减少库存', value: 'decrease' },
              ]}
            />
            <Button icon={<ReloadOutlined />} onClick={resetFilters}>
              重置
            </Button>
          </div>
          <Table<InventoryRecord>
            className="inventory-table"
            loading={loading}
            rowKey="id"
            columns={columns}
            dataSource={visibleRecords}
            scroll={{ x: 1150 }}
            pagination={{
              defaultPageSize: 8,
              showSizeChanger: true,
              pageSizeOptions: [8, 12, 20],
              showTotal: (total, range) => `第 ${range[0]}–${range[1]} 条，共 ${total} 条`,
            }}
            locale={{ emptyText: '暂无变动记录，请登记库存变动后查看' }}
          />
        </Card>
      </main>

      <Modal
        title={
          <div className="inventory-modal__title">
            <span className="inventory-modal__title-icon">
              <SwapOutlined />
            </span>
            <span>{editingRecord ? '编辑库存变动' : '登记库存变动'}</span>
          </div>
        }
        open={modalOpen}
        onCancel={closeModal}
        onOk={submitChange}
        okText={editingRecord ? '保存修改' : '确认登记'}
        confirmLoading={submitting}
        cancelButtonProps={{ disabled: submitting }}
        closable={!submitting}
        maskClosable={!submitting}
        keyboard={!submitting}
        okButtonProps={{ disabled: loading || !!error || !data.clock.synchronized }}
        cancelText="取消"
        destroyOnHidden
        width={680}
        className="inventory-change-modal"
      >
        <p className="inventory-modal__description">
          {editingRecord
            ? `原登记时间：${editingRecord.createdAt}（北京时间）。保存后按修改差额重新计算库存。`
            : '选择品牌和增减类型，逐行填写数量及对应备注；一次提交，每行保存一条记录。'}
        </p>
        {!editingRecord && <BusinessDateNotice clock={data.clock} mode="entry" />}
        <Form<InventoryChangeFormValues>
          form={form}
          initialValues={{ unit: DEFAULT_WEIGHT_UNIT, entries: [{ note: '' }] }}
          disabled={submitting}
          layout="vertical"
          requiredMark="optional"
        >
          <Form.Item
            label="变动类型"
            name="type"
            rules={[{ required: true, message: '请选择变动类型' }]}
          >
            <Radio.Group className="inventory-direction-picker">
              <Radio.Button value="increase">
                <ArrowUpOutlined /> 增加库存
              </Radio.Button>
              <Radio.Button value="decrease">
                <ArrowDownOutlined /> 减少库存
              </Radio.Button>
            </Radio.Group>
          </Form.Item>
          <Form.Item
            label="品牌名称"
            name="brand"
            rules={[{ required: true, message: '请选择品牌' }]}
          >
            <Select
              size="large"
              showSearch={{ optionFilterProp: 'label' }}
              placeholder="输入品牌名称搜索选择"
              notFoundContent="未找到匹配的品牌"
              options={availableBrands.map((brand) => ({ label: brand, value: brand }))}
            />
          </Form.Item>
          <InventoryChangeFields
            brands={data.brands}
            allowMultiple={!editingRecord}
            checkStock={!editingRecord}
          />
        </Form>
        <div className="inventory-modal__hint">
          <SwapOutlined />{' '}
          {editingRecord
            ? '编辑会更新原记录及相关品牌库存，保留原登记时间。'
            : '整批校验通过后统一保存，新增记录会显示在变动明细顶部。'}
        </div>
      </Modal>
    </div>
  );
}
