import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { useMemo } from 'react';
import { Alert } from 'antd';
import BusinessDateNotice from '@/components/BusinessDateNotice';
import { useInventoryData } from '@/services/inventory';
import { formatWeight } from '../../../shared/weight.mjs';
import './index.less';

function createChartOption(brands: Array<{ name: string; stockMg: number | null }>): EChartsOption {
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
    },
    grid: {
      top: 24,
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
      name: '库存重量（kg）',
      nameTextStyle: { color: '#718096', padding: [0, 0, 8, 0] },
      splitLine: { lineStyle: { color: '#edf2f7' } },
      axisLabel: { color: '#718096' },
    },
    series: [
      {
        name: '当前库存重量（kg）',
        type: 'bar',
        barMaxWidth: 42,
        data: brands.map((brand) => (brand.stockMg === null ? null : brand.stockMg / 1_000_000)),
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
}: {
  eyebrow: string;
  title: string;
  detail: string;
  items: Array<{ brand: string; amount: number; weightMg: number | null }>;
  tone: 'increase' | 'decrease';
  emptyText: string;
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
                  : formatWeight(item.weightMg)}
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
  const chartOption = useMemo(() => createChartOption(data.brands), [data.brands]);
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
          message="部分旧库存单位待确认，请到品牌管理确认后换算为 kg。"
        />
      )}
      <div className="home-page__top">
        <SummaryCard
          eyebrow="INCREASED"
          title="今日增加库存"
          detail={`今日登记的入库记录 · ${dateDetail}`}
          tone="increase"
          items={todayIncreases}
          emptyText={emptyText}
        />
        <SummaryCard
          eyebrow="DECREASED"
          title="今日减少库存"
          detail={`今日登记的出库记录 · ${dateDetail}`}
          tone="decrease"
          items={todayDecreases}
          emptyText={emptyText}
        />
      </div>

      <section className="chart-card">
        <div className="chart-card__heading">
          <div>
            <span className="summary-card__eyebrow">INVENTORY</span>
            <h2>各品牌当前库存重量</h2>
          </div>
          <span className="chart-card__badge">统一单位 kg · 实时</span>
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
