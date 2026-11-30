# editor-frontend-starter

基于 `C:\Users\wshh\Desktop\Cc\npm\frontend` 整理的新前端初始工程。保留 Umi Max 开发方式，原项目未修改。原业务页面、菜单接口、启动时登录请求和旧主题体系不迁入。

## 开始开发

使用 Node.js **24.15.0 或更高版本**（建议 Node 24 LTS）。进入本目录执行：

```bash
npm ci
npm run dev
```

按终端显示的地址打开页面，默认 `http://localhost:8000`。已安装依赖的工作目录可直接执行 `npm run dev`。

```bash
npm run setup         # 生成 Umi 临时类型和入口
npm run typecheck     # TypeScript 检查
npm run build         # 生产打包到 dist
npm run preview       # 预览生产产物
npm run format        # 格式化
npm run check         # 类型检查、生产构建
```

当前 `config/routes.ts` 为空，旧页面和布局已清理。后续新增页面放在 `src/pages`，再按需注册路由。

请求后端接口和读取本地 JSON 文件使用不同客户端，示例见[数据请求说明](docs/数据请求.md)。

## 依赖版本

2026-11-25 从 npm `latest` 查询并安装：

| 依赖              | 版本    |
| ----------------- | ------- |
| Umi Max           | 4.7.40  |
| Ant Design        | 6.7.2   |
| Ant Design Icons  | 6.3.4   |
| React / React DOM | 19.3.1  |
| Axios             | 1.21.1  |
| Day.js            | 1.11.23 |
| ECharts            | 6.1.0   |
| echarts-for-react  | 3.1.0   |
| Decimal.js         | 10.6.0  |
| Vitest            | 5.1.2   |
| Prettier          | 3.10.1  |

TypeScript 保持 5.9.3，以兼容 Umi 4 工具链；不是 TypeScript 最新主版本。直接依赖固定版本，`package-lock.json` 锁定依赖树。

Umi Max 自带的部分内部插件仍有旧 peerDependencies 声明，因此 `.npmrc` 使用 `legacy-peer-deps=true`；并未将框架内部依赖一律强制覆盖到最新版。新工程未引入仅声明兼容 Ant Design 4/5 的 Pro Components，也未启用其布局插件。

## 页面与公共组件

当前没有已注册的业务页面，后续页面由业务按需添加到 `src/pages` 并注册到 `config/routes.ts`。

从原项目迁移并适配的组件：`DndTable`、`NButton`、`NButtonBox`、`DraftIcon`、`DragLine`、`HorizontalDrag`、`VerticalDrag`、`RightMenu`、`TipsModal`、`OperateQueryUI`、`XmlViewer`、`SliderBtns`、`DatePicker`。`DatePicker` 改用 Ant Design 6 原生组件，`DndTable` 单元格编辑已移除播出状态等业务判断。

公共查询表单的字段接口、重置行为和扩展方式见 [表单组件开发指南](./docs/表单组件.md)。`SearchForm`、`InlineSearch` 和 `ExpandedSearch` 共用实现；频道、人员、部门和密级选择器通过 `render` 注入，由新页面维护自己的服务。

主题相关配置、主题文件、主题缓存/切换、旧全局样式、彩色渐变按钮和组件内旧配色已去除。当前使用组件库默认外观；未预设新的品牌色。`public/iconfont` 是保留公共图标所需资源，不包含旧主题切换逻辑。

表单 schema、重置规则和旧字段映射见 [表单组件开发指南](./docs/表单组件.md)；完整目录和公共方法见 [代码结构](./docs/代码结构.md)。迁移范围和验证限制见 [迁移说明](./MIGRATION.md)。

## 接口接入

复制 `.env.example` 为 `.env.local`，按需要填写：

```dotenv
UMI_APP_API_BASE_URL=/api
API_PROXY_TARGET=http://localhost:8080
```

前者是浏览器端 API 前缀，后者只用于本地开发代理。生产部署需要服务器配置转发。环境变量变更后重启开发服务。

`src/utils/auth.ts` 提供 `setAuthorization` / `getAuthorization`，`src/app.tsx` 中的 Umi 请求拦截器每次读取最新 token。后端 API 与本地 JSON 文件分别通过 `requestBackend` 和 `requestLocalJson` 访问，详见[数据请求说明](./docs/数据请求.md)。新项目自行接入登录、权限、错误码和后端响应结构。未携带旧内网地址、密钥或用户缓存。

## 验证记录

- TypeScript 检查通过。
- `npm run typecheck` 通过。
- `npm run build` 通过。
- 自动化测试目录已按需移除；`npm run check` 执行类型检查和生产构建。

打包产物和自动生成目录不包含在源码压缩包内。
