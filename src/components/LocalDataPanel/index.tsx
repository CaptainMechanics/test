import { useEffect, useState } from 'react';
import { Alert, App, Button, Card, Input, Space, Typography } from 'antd';
import {
  connectMockDirectory,
  getMockDirectoryStatus,
  requestLocalJson,
  saveLocalJson,
} from '@/services/localData';
import type { MockFolderStatus } from '@/services/localData';

const statusText: Record<MockFolderStatus, string> = {
  unsupported: '当前浏览器不支持文件夹读写，请使用 Chrome 或 Edge。',
  'not-connected': '点击连接并选择桌面，将在所选目录下创建或复用 Mock 文件夹。',
  'needs-permission': '需要重新授权，请点击连接；目录已移动或删除时可重新选择。',
  connected: 'Mock 文件夹已连接，本地 JSON 数据会保存在其中。',
};

export default function LocalDataPanel() {
  const { message } = App.useApp();
  const [status, setStatus] = useState<MockFolderStatus>();
  const [busy, setBusy] = useState(false);
  const [path, setPath] = useState('example.json');
  const [content, setContent] = useState('{\n  "message": "本地数据"\n}');

  useEffect(() => {
    let active = true;
    getMockDirectoryStatus()
      .then((value) => {
        if (active) setStatus(value);
      })
      .catch(() => {
        if (active) setStatus('not-connected');
      });
    return () => {
      active = false;
    };
  }, []);

  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        void message.error(error instanceof Error ? error.message : '本地文件操作失败');
      }
    } finally {
      setBusy(false);
      try {
        setStatus(await getMockDirectoryStatus());
      } catch {
        setStatus('not-connected');
      }
    }
  };

  return (
    <Card title="本地数据">
      <Space orientation="vertical" style={{ width: '100%' }}>
        <Alert
          showIcon
          type={status === 'connected' ? 'success' : 'info'}
          title={status ? statusText[status] : '正在检查本地目录…'}
        />
        <Space>
          <Button
            disabled={!status || status === 'unsupported' || busy}
            onClick={() => void run(() => connectMockDirectory())}
          >
            连接本地数据
          </Button>
          <Button
            disabled={!status || status === 'unsupported' || busy}
            onClick={() => void run(() => connectMockDirectory(true))}
          >
            重新选择目录
          </Button>
        </Space>
        <Typography.Text>文件路径（相对于 Mock 文件夹）</Typography.Text>
        <Input
          aria-label="本地 JSON 文件路径"
          value={path}
          disabled={busy}
          onChange={(event) => setPath(event.target.value)}
        />
        <Input.TextArea
          aria-label="本地 JSON 内容"
          rows={7}
          value={content}
          disabled={busy}
          onChange={(event) => setContent(event.target.value)}
        />
        <Space>
          <Button
            disabled={status !== 'connected' || busy}
            onClick={() =>
              void run(async () => {
                const data = await requestLocalJson(path);
                setContent(JSON.stringify(data, null, 2));
                void message.success('已读取本地文件');
              })
            }
          >
            读取 JSON
          </Button>
          <Button
            type="primary"
            disabled={status !== 'connected' || busy}
            onClick={() =>
              void run(async () => {
                await saveLocalJson(path, JSON.parse(content));
                void message.success('已保存到 Mock 文件夹');
              })
            }
          >
            保存 JSON（覆盖同名文件）
          </Button>
        </Space>
      </Space>
    </Card>
  );
}
