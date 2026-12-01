import { Card } from 'antd';
import { WeightConversionPanel } from '@/components/WeightConverter';
import './index.less';

export default function WeightConversionPage() {
  return (
    <main className="weight-conversion-page">
      <div className="weight-conversion-page__heading">
        <h1>重量换算</h1>
        <p>吨、公斤、斤、克实时互换，方便核对出入库重量。</p>
      </div>
      <Card title="单位换算">
        <WeightConversionPanel />
      </Card>
    </main>
  );
}
