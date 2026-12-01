import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { useMemo, useState } from 'react';
import { Alert, Select } from 'antd';
import BusinessDateNotice from '@/components/BusinessDateNotice';
import { useInventoryData } from '@/services/inventory';
import {
  DEFAULT_WEIGHT_UNIT,
  WEIGHT_UNITS,
  formatWeight,
  milligramsToDecimal,
  type WeightUnit,
} from '../../../shared/weight.mjs';
import './index.less';

function createChartOption(
  brands: Array<{ name: string; stockMg: number | null }>,
  unit: WeightUnit,
): EChartsOption {
  const symbol = WEIGHT_UNITS.find((item) => item.value === unit)!.symbol;
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
    },
    grid: {
      top: 44,
      right: 24,
      bottom: 32,
      left: 48,
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: brands.map((brand) => brand.name),
      axisTick: { alignWithLabel: true },
      axisLine: { lineStyle: { color: '#d9e2f0' } },
      axisLabel: { color: '#718096' },
    },
    yAxis: {
      type: 'value',
      name: `库存重量（${symbol}）`,
      min: 0,
      nameTextStyle: { color: '#718096', padding: [0, 0, 8, 0] },
      splitLine: { lineStyle: { color: '#edf2f7' } },
      axisLabel: { color: '#718096' },
    },
    series: [
      {
        name: `当前库存重量（${symbol}）`,
        type: 'bar',
        barMaxWidth: 42,
        data: brands.map((brand) =>
          brand.stockMg === null ? null : Number(milligramsToDecimal(brand.stockMg, unit)),
        ),
        itemStyle: {
          borderRadius: [6, 6, 0, 0],
          color: '#4f7cff',
        },
      },
    ],
    graphic:
      brands.length === 0
        ? {
            type: 'text',
            left: 'center',
            top: 'middle',
            style: {
              text: '暂无品牌数据，请先添加品牌',
              fill: '#93a0b3',
              fontSize: 14,
            },
          }
        : undefined,
  };
}

function SummaryCard({
  eyebrow,
  title,
  detail,
  items,
  tone,
  emptyText,
  unit,
}: {
  eyebrow: string;
  title: string;
  detail: string;
  items: Array<{ brand: string; amount: number; weightMg: number | null }>;
  tone: 'increase' | 'decrease';
  emptyText: string;
  unit: WeightUnit;
}) {
  return (
    <section className="summary-card">
      <div className="summary-card__heading">
        <span className="summary-card__eyebrow">{eyebrow}</span>
        <span className="summary-card__status">当日记录</span>
      </div>
      <h2>{title}</h2>
      <p>{detail}</p>
      <ul className="inventory-list">
        {items.length ? (
          items.map((item, index) => (
            <li key={`${item.brand}-${index}`}>
              <span className="inventory-list__brand">{item.brand}</span>
              <strong className={`inventory-list__amount inventory-list__amount--${tone}`}>
                {tone === 'increase' ? '+' : '-'}
                {item.weightMg === null
                  ? `${item.amount}（原单位待确认）`
                  : formatWeight(item.weightMg, unit)}
              </strong>
            </li>
          ))
        ) : (
          <li className="inventory-list__empty">{emptyText}</li>
        )}
      </ul>
    </section>
  );
}

export default function HomePage() {
  const { data, loading, error } = useInventoryData();
  const [overviewUnit, setOverviewUnit] = useState<WeightUnit>(DEFAULT_WEIGHT_UNIT);
  const [chartUnit, setChartUnit] = useState<WeightUnit>(DEFAULT_WEIGHT_UNIT);
  const chartOption = useMemo(
    () => createChartOption(data.brands, chartUnit),
    [data.brands, chartUnit],
  );
  const currentDate = data.clock.currentDate;
  const todayRecords = currentDate
    ? data.records.filter((record) => record.createdAt.startsWith(`${currentDate} `))
    : [];
  const todayIncreases = todayRecords
    .filter((record) => record.type === 'increase')
    .map((record) => ({ brand: record.brand, amount: record.quantity, weightMg: record.weightMg }));
  const todayDecreases = todayRecords
    .filter((record) => record.type === 'decrease')
    .map((record) => ({ brand: record.brand, amount: record.quantity, weightMg: record.weightMg }));
  const dateDetail = currentDate ? `${currentDate} · 北京时间` : '正在等待网络校时';
  const emptyText = loading
    ? '正在加载…'
    : !data.clock.synchronized
      ? '时间未校准，暂无法统计当日记录'
      : error
        ? '记录加载失败，请检查本地数据服务'
        : '今日暂无记录';

  return (
    <main className="home-page">
      {error && <Alert className="home-page__notice" showIcon type="error" message={error} />}
      <BusinessDateNotice clock={data.clock} className="home-page__notice" />
      {data.brands.some((brand) => brand.stockMg === null) && (
        <Alert
          className="home-page__notice"
          type="warning"
          showIcon
          message="部分旧库存单位待确认，请到品牌管理确认原重量单位。"
        />
      )}
      <div className="home-page__unit-picker">
        <span id="overview-weight-unit-label">概览重量单位</span>
        <Select<WeightUnit>
          aria-labelledby="overview-weight-unit-label"
          value={overviewUnit}
          onChange={setOverviewUnit}
          options={WEIGHT_UNITS}
        />
      </div>
      <div className="home-page__top">
        <SummaryCard
          eyebrow="INCREASED"
          title="今日增加库存"
          detail={`今日登记的入库记录 · ${dateDetail}`}
          tone="increase"
          items={todayIncreases}
          emptyText={emptyText}
          unit={overviewUnit}
        />
        <SummaryCard
          eyebrow="DECREASED"
          title="今日减少库存"
          detail={`今日登记的出库记录 · ${dateDetail}`}
          tone="decrease"
          items={todayDecreases}
          emptyText={emptyText}
          unit={overviewUnit}
        />
      </div>

      <section className="chart-card">
        <div className="chart-card__heading">
          <div>
            <span className="summary-card__eyebrow">INVENTORY</span>
            <h2>各品牌当前库存重量</h2>
          </div>
          <div className="chart-card__unit-picker">
            <span id="chart-weight-unit-label">图表单位</span>
            <Select<WeightUnit>
              aria-labelledby="chart-weight-unit-label"
              value={chartUnit}
              onChange={setChartUnit}
              options={WEIGHT_UNITS}
            />
          </div>
        </div>
        <div className="chart-card__body">
          <ReactECharts
            option={chartOption}
            notMerge
            lazyUpdate
            style={{ width: '100%', height: '100%' }}
          />
        </div>
      </section>
    </main>
  );
}
