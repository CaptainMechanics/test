import { useState } from 'react';
import { App, Card, Typography } from 'antd';
import NButtonBox from '@/components/NButtonBox';
import SearchForm from '@/components/SearchForm';
import DndTable from '@/components/DndTable';
import TipsModal from '@/components/TipsModal';
import XmlViewer from '@/components/XmlViewer';

const initialRows = [
  { id: '1', name: '示例记录 A', status: '待处理' },
  { id: '2', name: '示例记录 B', status: '已完成' },
];
const columns = [
  { title: '名称', dataIndex: 'name', key: 'name', width: 240 },
  { title: '状态', dataIndex: 'status', key: 'status', width: 160 },
];

export default function Components() {
  const [rows, setRows] = useState(initialRows);
  const [modalOpen, setModalOpen] = useState(false);
  const { message } = App.useApp();
  return (
    <div className="page-stack">
      <Typography.Title level={2}>公共组件</Typography.Title>
      <Card title="按钮组与弹窗">
        <NButtonBox
          btnList={[
            {
              title: '打开弹窗',
              type: 'text_icon',
              icon: 'newBuild',
              event: () => setModalOpen(true),
            },
            {
              title: '刷新',
              type: 'text_icon',
              icon: 'refresh',
              event: () => {
                setRows(initialRows);
                void message.success('已刷新');
              },
            },
          ]}
        />
      </Card>
      <Card title="查询与表格">
        <SearchForm
          fields={[{ key: 'name', title: '名称', type: 'input' }]}
          onSearch={(values) =>
            setRows(initialRows.filter((row) => row.name.includes(String(values.name || ''))))
          }
          onClear={() => setRows(initialRows)}
        />
        <div className="table-demo">
          <DndTable columns={columns} data={rows} pagination={false} virtual={false} />
        </div>
      </Card>
      <Card title="XML 查看">
        <XmlViewer xmlData={'<project><name>新项目</name></project>'} collapsible />
      </Card>
      <TipsModal
        visible={modalOpen}
        title="示例弹窗"
        onConfirm={() => setModalOpen(false)}
        onCancel={() => setModalOpen(false)}
      >
        可以在此添加新的内容。
      </TipsModal>
    </div>
  );
}
