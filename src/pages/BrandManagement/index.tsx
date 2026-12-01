import {
  ArrowDownOutlined,
  EditOutlined,
  DeleteOutlined,
  PlusOutlined,
  SearchOutlined,
  ShopOutlined,
  TagOutlined,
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
  Popconfirm,
  Row,
  Select,
  Table,
  Tooltip,
  type TableColumnsType,
} from 'antd';
import { useMemo, useState } from 'react';
import BusinessDateNotice from '@/components/BusinessDateNotice';
import WeightFields from '@/components/WeightFields';
import {
  WEIGHT_UNITS,
  DEFAULT_WEIGHT_UNIT,
  formatWeight,
  milligramsToDecimal,
  sumMilligrams,
  toMilligrams,
} from '../../../shared/weight.mjs';
import {
  addInventoryBrand,
  confirmInventoryWeightUnit,
  deleteInventoryBrand,
  updateBrandOpeningStock,
  useInventoryData,
  type InventoryBrand,
  type WeightUnit,
} from '@/services/inventory';
import './index.less';

type BrandFormValues = { name: string; initialQuantity: string | number; unit: WeightUnit };
type OpeningStockFormValues = { quantity: string | number; unit: WeightUnit };
function SummaryCard({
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
    <Card className="brand-summary-card" bordered={false}>
      <div className="brand-summary-card__top">
        <span>{label}</span>
        <span className={`brand-summary-card__icon brand-summary-card__icon--${tone}`}>{icon}</span>
      </div>
      <div className="brand-summary-card__value">
        {value === null ? '—' : typeof value === 'number' ? value.toLocaleString() : value}
        <small>{suffix}</small>
      </div>
    </Card>
  );
}

export default function BrandManagementPage() {
  const { message } = App.useApp();
  const { data, loading, error } = useInventoryData();
  const [brandForm] = Form.useForm<BrandFormValues>();
  const [changeForm] = Form.useForm<OpeningStockFormValues>();
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<InventoryBrand | null>(null);
  const [submittingChange, setSubmittingChange] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [legacyBrand, setLegacyBrand] = useState<InventoryBrand | null>(null);
  const [legacyUnit, setLegacyUnit] = useState<WeightUnit>('kg');
  const [deletingBrandId, setDeletingBrandId] = useState<string | null>(null);
  const hasLegacyData =
    data.brands.some((brand) => brand.stockMg === null) ||
    data.records.some((record) => record.weightMg === null);

  const query = keyword.trim().toLowerCase();
  const visibleBrands = data.brands.filter((brand) => brand.name.toLowerCase().includes(query));
  const currentMonthRecords = useMemo(
    () =>
      data.clock.currentMonth
        ? data.records.filter((record) =>
            record.createdAt.startsWith(`${data.clock.currentMonth}-`),
          )
        : [],
    [data.records, data.clock.currentMonth],
  );
  const totalStock = sumMilligrams(data.brands.map((brand) => brand.stockMg));

  const openChangeModal = (brand: InventoryBrand) => {
    changeForm.resetFields();
    changeForm.setFieldsValue({
      unit: DEFAULT_WEIGHT_UNIT,
      quantity:
        brand.openingStockMg == null
          ? undefined
          : milligramsToDecimal(brand.openingStockMg, DEFAULT_WEIGHT_UNIT),
    });
    setEditingBrand(brand);
  };

  const closeChangeModal = () => {
    setEditingBrand(null);
    changeForm.resetFields();
  };

  const submitBrand = async () => {
    const values = await brandForm.validateFields();
    const result = await addInventoryBrand(values.name, values.initialQuantity, values.unit);
    if (!result.ok) {
      message.error(result.message);
      return;
    }
    setBrandModalOpen(false);
    brandForm.resetFields();
    message.success(
      result.createdAt
        ? `品牌已添加，登记日期：${result.createdAt.slice(0, 10)}（北京时间）`
        : '品牌已添加',
    );
  };

  const submitChange = async () => {
    if (submittingChange || !editingBrand) return;
    setSubmittingChange(true);
    try {
      const values = await changeForm.validateFields();
      const result = await updateBrandOpeningStock(editingBrand.id, values.quantity, values.unit);
      if (!result.ok) {
        message.error(result.message);
        return;
      }
      closeChangeModal();
      message.success('期初总库存已更新，当前库存已重新计算；不新增出入库记录');
    } catch {
      // Form fields display validation errors and preserve the current entries.
    } finally {
      setSubmittingChange(false);
    }
  };

  const confirmOldUnit = async () => {
    if (!legacyBrand) return;
    const result = await confirmInventoryWeightUnit(legacyBrand.name, legacyUnit);
    if (!result.ok) {
      message.error(result.message);
      return;
    }
    setLegacyBrand(null);
    message.success('旧数据已统一换算为 kg，原登记时间保持不变');
  };

  const deleteBrand = async (brand: InventoryBrand) => {
    setDeletingBrandId(brand.id);
    try {
      const result = await deleteInventoryBrand(brand.id);
      if (!result.ok) {
        message.error(result.message);
        return;
      }
      message.success('品牌及其库存、变动记录已删除');
    } finally {
      setDeletingBrandId(null);
    }
  };

  const columns: TableColumnsType<InventoryBrand> = [
    {
      title: '品牌名称',
      dataIndex: 'name',
      key: 'name',
      width: 210,
      render: (name: string) => (
        <span className="brand-table__name">
          <span className="brand-table__avatar">{name.slice(0, 1)}</span>
          <span>{name}</span>
        </span>
      ),
    },
    {
      title: '期初总库存',
      key: 'openingStock',
      width: 160,
      render: (_, brand) =>
        brand.openingStockMg == null ? '待核对' : formatWeight(brand.openingStockMg),
    },
    {
      title: '当前库存重量',
      dataIndex: 'stock',
      key: 'stock',
      width: 160,
      render: (stock: number, brand) => (
        <span className="brand-table__stock">
          {brand.stockMg === null ? `原值 ${stock}（单位待确认）` : formatWeight(brand.stockMg)}
        </span>
      ),
    },
    {
      title: '本月增加',
      key: 'monthIncrease',
      width: 150,
      render: (_, brand) => {
        if (!data.clock.currentMonth) return '—';
        if (brand.stockMg === null) return '单位待确认';
        const quantity = sumMilligrams(
          currentMonthRecords
            .filter((record) => record.brand === brand.name && record.type === 'increase')
            .map((record) => record.weightMg),
        );
        return <span className="brand-table__increase">+{formatWeight(quantity)}</span>;
      },
    },
    {
      title: '本月减少',
      key: 'monthDecrease',
      width: 150,
      render: (_, brand) => {
        if (!data.clock.currentMonth) return '—';
        if (brand.stockMg === null) return '单位待确认';
        const quantity = sumMilligrams(
          currentMonthRecords
            .filter((record) => record.brand === brand.name && record.type === 'decrease')
            .map((record) => record.weightMg),
        );
        return <span className="brand-table__decrease">−{formatWeight(quantity)}</span>;
      },
    },
    {
      title: '添加时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (value: string) => <span className="brand-table__date">{value}</span>,
    },
    {
      title: '库存操作',
      key: 'actions',
      width: 300,
      fixed: 'right',
      render: (_, brand) => (
        <div className="brand-table__actions">
          {(brand.stockMg === null ||
            data.records.some(
              (record) => record.brand === brand.name && record.weightMg === null,
            )) && (
            <Button
              type="link"
              onClick={() => {
                setLegacyUnit('kg');
                setLegacyBrand(brand);
              }}
              disabled={loading || !!error}
            >
              确认原单位
            </Button>
          )}
          <Button
            type="link"
            icon={<EditOutlined />}
            disabled={loading || !!error || !data.clock.synchronized || brand.stockMg === null}
            onClick={() => openChangeModal(brand)}
          >
            修改总库存
          </Button>
          <Tooltip
            title={
              brand.stockMg === null
                ? '库存重量单位待确认，请先确认原单位并清空库存后再删除'
                : brand.stockMg !== 0
                  ? '库存未清空，请先清空库存后再删除品牌'
                  : undefined
            }
          >
            <span>
              <Popconfirm
                title={`确认删除品牌“${brand.name}”？`}
                description="将永久删除该品牌及其库存、全部历史变动记录，删除后无法恢复。"
                okText="确认删除"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                disabled={brand.stockMg !== 0 || loading || !!error || deletingBrandId !== null}
                onConfirm={() => deleteBrand(brand)}
              >
                <Button
                  type="link"
                  danger
                  icon={<DeleteOutlined />}
                  loading={deletingBrandId === brand.id}
                  disabled={brand.stockMg !== 0 || loading || !!error || deletingBrandId !== null}
                >
                  删除
                </Button>
              </Popconfirm>
            </span>
          </Tooltip>
        </div>
      ),
    },
  ];

  return (
    <div className="brand-management-page">
      <main className="brand-management-content">
        <div className="brand-page-heading">
          <div>
            <div className="brand-page-heading__eyebrow">INVENTORY · BRANDS</div>
            <h1>品牌管理</h1>
            <p>维护品牌期初总库存；当前库存＝期初总库存＋入库－出库，出入库请到变动记录登记。</p>
          </div>
          <Button
            type="primary"
            size="large"
            icon={<PlusOutlined />}
            disabled={loading || !!error || !data.clock.synchronized}
            onClick={() => {
              brandForm.resetFields();
              setBrandModalOpen(true);
            }}
          >
            添加品牌
          </Button>
        </div>

        {error && (
          <Alert showIcon type="error" message="无法连接本地数据服务" description={error} />
        )}
        <BusinessDateNotice clock={data.clock} />
        {data.brands.some((brand) => brand.stockMg !== null && brand.openingStockMg === null) && (
          <Alert
            showIcon
            type="warning"
            message="部分品牌的期初总库存待核对"
            description="旧数据无法推算出有效期初总库存；当前库存和历史记录已保留，请点击对应品牌的“修改总库存”录入正确期初数量。"
          />
        )}
        {hasLegacyData && (
          <Alert
            showIcon
            type="warning"
            message="旧数据重量单位待确认"
            description="旧版本没有保存重量单位。请在对应品牌点击“确认原单位”，再继续出入库；当前总重量只统计已确认的数据，旧登记日期不会改变。"
          />
        )}

        <Row gutter={[16, 16]}>
          <Col xs={24} sm={8}>
            <SummaryCard
              label="品牌总数"
              value={data.brands.length}
              suffix="个"
              tone="blue"
              icon={<TagOutlined />}
            />
          </Col>
          <Col xs={24} sm={8}>
            <SummaryCard
              label={hasLegacyData ? '当前已确认总重量' : '当前总库存重量'}
              value={formatWeight(totalStock)}
              suffix=""
              tone="green"
              icon={<ShopOutlined />}
            />
          </Col>
          <Col xs={24} sm={8}>
            <SummaryCard
              label="本月库存调整"
              value={data.clock.currentMonth ? currentMonthRecords.length : null}
              suffix="次"
              tone="red"
              icon={<ArrowDownOutlined />}
            />
          </Col>
        </Row>

        <Card className="brand-table-card" bordered={false}>
          <div className="brand-table-card__heading">
            <div>
              <h2>品牌列表</h2>
              <span>共 {visibleBrands.length} 个品牌</span>
            </div>
            <Input
              allowClear
              className="brand-table-card__search"
              prefix={<SearchOutlined />}
              placeholder="搜索品牌名称"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>
          <Table<InventoryBrand>
            className="brand-table"
            loading={loading}
            rowKey="name"
            columns={columns}
            dataSource={visibleBrands}
            scroll={{ x: 1310 }}
            pagination={{
              defaultPageSize: 50,
              showSizeChanger: true,
              pageSizeOptions: [20, 50, 100],
              showTotal: (total, range) => `第 ${range[0]}–${range[1]} 个，共 ${total} 个`,
            }}
            locale={{ emptyText: '暂无品牌数据，请先添加品牌' }}
          />
        </Card>
      </main>

      <Modal
        title="添加品牌"
        open={brandModalOpen}
        onCancel={() => setBrandModalOpen(false)}
        onOk={submitBrand}
        okText="确认添加"
        okButtonProps={{ disabled: loading || !!error || !data.clock.synchronized }}
        cancelText="取消"
        destroyOnHidden
        width={440}
        className="brand-management-modal"
      >
        <p className="brand-modal__description">
          填写品牌期初总库存，默认单位为吨；不会生成入库记录，也不计入今日或本月入库。
        </p>
        <BusinessDateNotice clock={data.clock} mode="entry" />
        <Form<BrandFormValues>
          form={brandForm}
          initialValues={{ initialQuantity: '0', unit: DEFAULT_WEIGHT_UNIT }}
          layout="vertical"
          requiredMark="optional"
        >
          <Form.Item
            label="品牌名称"
            name="name"
            rules={[
              { required: true, whitespace: true, message: '请输入品牌名称' },
              { max: 40, message: '品牌名称最多 40 个字符' },
            ]}
          >
            <Input size="large" maxLength={40} placeholder="例如：广西白糖" />
          </Form.Item>
          <WeightFields name="initialQuantity" label="期初总库存重量" allowZero />
        </Form>
      </Modal>

      <Modal
        title={
          <div className="brand-change-modal__title">
            <EditOutlined /> 修改期初总库存
          </div>
        }
        open={!!editingBrand}
        onCancel={closeChangeModal}
        onOk={submitChange}
        okText="保存总库存"
        confirmLoading={submittingChange}
        cancelButtonProps={{ disabled: submittingChange }}
        closable={!submittingChange}
        maskClosable={!submittingChange}
        keyboard={!submittingChange}
        okButtonProps={{ disabled: loading || !!error || !data.clock.synchronized }}
        cancelText="取消"
        destroyOnHidden
        width={500}
        className="brand-management-modal"
      >
        <p className="brand-modal__description">
          品牌：{editingBrand?.name}
          。修改后按“期初总库存＋入库－出库”重新计算当前库存，不新增出入库记录。
        </p>
        <Form<OpeningStockFormValues>
          form={changeForm}
          initialValues={{ unit: DEFAULT_WEIGHT_UNIT }}
          disabled={submittingChange}
          layout="vertical"
          requiredMark="optional"
        >
          <WeightFields name="quantity" label="期初总库存重量" allowZero />
        </Form>
      </Modal>
      <Modal
        title="确认旧数据的原重量单位"
        open={!!legacyBrand}
        onCancel={() => setLegacyBrand(null)}
        onOk={confirmOldUnit}
        okText="确认并换算为 kg"
        cancelText="取消"
        destroyOnHidden
      >
        <Alert
          type="warning"
          showIcon
          message="请按旧数据录入时的实际单位选择"
          description="当前库存和该品牌旧记录会统一换算为 kg；不会新增出入库，也不会改变原登记时间。升级前数据库已保存在 data/backups 中。"
        />
        <p style={{ marginTop: 16 }}>
          品牌：{legacyBrand?.name}；原库存数值：{legacyBrand?.stock}
        </p>
        <Select<WeightUnit>
          aria-label="旧数据原单位"
          value={legacyUnit}
          onChange={setLegacyUnit}
          options={WEIGHT_UNITS}
          style={{ width: '100%' }}
        />
        <p style={{ marginTop: 12 }}>
          换算后库存：
          {(() => {
            try {
              return legacyBrand
                ? formatWeight(legacyBrand.stockMg ?? toMilligrams(legacyBrand.stock, legacyUnit))
                : '—';
            } catch {
              return '超出可换算范围，请核对原单位';
            }
          })()}
        </p>
      </Modal>
    </div>
  );
}
