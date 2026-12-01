# editor-frontend-starter

`main` 定位为公共能力参考分支，供业务分支参考和复用布局、存储、重量计算、网络时间与迁移实现，不承担具体业务页面。

工程基于 `C:\Users\wshh\Desktop\Cc\npm\frontend` 整理，保留 Umi Max 开发方式，原项目未修改。原业务页面、菜单接口、启动时登录请求和旧主题体系不迁入。

## 开始开发

使用 Node.js **24.15.0 或更高版本**（建议 Node 24 LTS）。进入本目录执行：

```bash
npm ci
npm run dev
```

开发命令会同时启动 Umi 页面和本地 SQLite 数据服务。按终端显示的地址打开页面，默认 `http://localhost:8000`；开发数据服务固定使用 `http://127.0.0.1:4171`。已安装依赖的工作目录可直接执行 `npm run dev`。

```bash
npm run setup         # 生成 Umi 临时类型和入口
npm run typecheck     # TypeScript 检查
npm run build         # 生产打包到 dist
npm run package:local # Windows x64 便携完整包及独立页面更新包，输出到 release
npm run preview       # 预览生产产物
npm run serve:local   # 使用 dist 和本地 SQLite 服务运行
npm test              # 重量、SQLite、迁移与网络时间回归测试
npm run format        # 格式化
npm run check         # 类型检查、生产构建
```

新增页面放在 `src/pages`，并在 `config/routes.ts` 注册名称、图标和路径。布局通过 Umi Max 内置 Layout 配置，采用顶部栏、侧边菜单与内容标签页；首页标签固定，其他页面可关闭，切换时保留页面状态。菜单、标签和浏览器前进后退通过 Umi 路由同步。

## 从 1130 同步的公共能力

`main` 仅注册参考首页，未知地址统一返回参考首页。原 `/home`、`/table`、`/settings`、`/weight-conversion` 和独立 404 页面已清理；公共组件示例源码保留供接入参考，默认不注册路由。白糖库存概览、品牌管理和变动记录页面保留在业务分支，业务数据不复制到参考分支。

### 本地存储与部署

`server/local-server.mjs` 使用 Node.js 内置 SQLite，将数据保存在 `data/inventory.sqlite`。迁入的库存数据层保留 `brands`、`stocks`、`inventory_changes` 表及 `/api/inventory`、`/api/brands`、`/api/changes`、`/api/migrate`、`/api/brands/weight-unit` 接口；`src/services/inventory.ts` 提供对应类型、调用和刷新 Hook，供后续业务按需接入。基础页面不会自动展示或写入库存业务数据。原有浏览器目录 JSON 功能继续保留。

生产运行先执行 `npm run build`，再执行 `npm run serve:local`，打开终端显示的本地地址。生产页面通过同源接口访问数据；服务默认使用 4171，端口占用时依次尝试后续 20 个端口。可通过 `INVENTORY_DATA_DIR` 指定数据目录，通过 `INVENTORY_PORT` 修改生产端口。开发模式请保持 4171。

`data/` 独立于 `dist/`，重新构建前端不会覆盖数据库。更新程序前关闭旧服务，备份完整 `data/` 文件夹；不要让不同版本同时使用同一个数据库。部署应复制 `dist/`、`server/`、`shared/`、`package.json` 和 `package-lock.json` 等运行文件，在 Node.js 24.15+ 环境执行 `npm ci`；需要迁移已有数据时一并复制 `data/`。

`scripts/start-package.cmd` 是 Windows 便携包的启动模板，打包时放到包根目录作为 `start.cmd`。完整包将数据库与程序分开存放：

```text
应用目录/
├─ start.cmd          双击启动，固定读取旁边的 data/
├─ data/              inventory.sqlite 数据库和 backups/ 备份
└─ page/              页面、服务程序和运行环境
   ├─ dist/
   ├─ server/
   ├─ shared/
   └─ runtime/
```

Windows x64 下执行 `npm run package:local`，会在 `release/` 生成带构建编号的完整 ZIP 和
`-page-update.zip` 更新包。完整包内置 Node.js，不附带已有业务数据库；更新包只包含 `page/`。
更新时关闭程序、备份整个 `data/`，再整体替换 `page/`，保留原 `data/` 和 `start.cmd`。
首次从旧包迁移时，关闭旧程序并备份，将旧包完整 `data/` 复制到新包根目录，然后双击 `start.cmd`。
启动后自动打开实际端口的浏览器页面。

打包会下载对应 Node.js 版本的开源许可证。离线时先执行 `npm run build`，再执行
`node scripts/package.mjs --node-license <对应版本的许可证文件>`。
替换程序文件不会覆盖业务数据库；新程序启动后如需升级表结构，仍可能备份并修改
`data/inventory.sqlite`。SQLite 的表结构与记录保存在同一数据库文件内，升级前必须保留数据备份。

### 精确重量计算

`shared/weight.mjs` 与 `shared/weight.d.mts` 提供前后端共用的换算和类型。支持吨、公斤、斤（市斤）、克，默认公斤；1 吨 = 1000 kg，1 kg = 2 斤 = 1000 克。输入字符串经 BigInt 精确转换为整数毫克，最小精度 0.001 克，拒绝负数、低于毫克精度和超出安全整数范围的输入。库存更新由服务端在事务中读取并校验，避免前端余额过期或出库超额。

`WeightFields` 提供表单录入和换算预览，`WeightConverter` 提供快捷弹窗和可嵌入面板；参考分支保留这些公共组件与重量计算工具，独立换算页面已清理。`decimal.js` 随 1130 的依赖同步保留，但当前重量计算使用 BigInt 与安全整数，不依赖 Decimal。旧浏览器数据迁移中的兼容数值处理仍使用 Number。

### 网络时间与旧数据迁移

`server/network-clock.mjs` 通过 NTP 校准北京时间（UTC+8），校时后以单调计时器继续计时，不受运行中修改电脑日期或时区影响。每 10 分钟重新校时，失败后每 30 秒重试；本次运行已校准后允许离线持续计时最多 24 小时。首次未校时或超过离线时限时，暂停新增品牌和库存变动，已有数据仍可读取。重启后需要重新校时。

默认 NTP 服务器为 `ntp.aliyun.com`、`ntp1.aliyun.com`、`time.cloudflare.com`，需要网络允许 UDP 123。可通过 `INVENTORY_NTP_SERVERS`（英文逗号分隔）和 `INVENTORY_NTP_PORT` 配置。`GET /api/time` 返回服务端时间状态，`BusinessDateNotice` 可显示当前日期和登记日期提示。

首次使用旧数据库会在 `data/backups/` 自动备份后增加重量字段。旧数值不会被猜测为某个重量单位；需调用单位确认接口明确原单位后再换算，确认前再次备份，保留原始登记时间。`useInventoryData` 接入后可通过 `/api/migrate` 将旧浏览器库存数据迁入空库，同时每 15 秒及窗口重新聚焦时刷新数据。网络时间功能不会重写历史记录日期。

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
| ECharts           | 6.1.0   |
| echarts-for-react | 3.1.0   |
| Decimal.js        | 10.6.0  |
| Prettier          | 3.10.1  |

TypeScript 保持 5.9.3，以兼容 Umi 4 工具链；不是 TypeScript 最新主版本。直接依赖固定版本，`package-lock.json` 锁定依赖树。

Umi Max 自带的部分内部插件仍有旧 peerDependencies 声明，因此 `.npmrc` 使用 `legacy-peer-deps=true`；并未将框架内部依赖一律强制覆盖到最新版。布局使用 Umi Max 内置 Layout 插件及其已有的 ProLayout 依赖。

## 页面与公共组件

- `/`：公共能力参考首页，作为固定标签入口。
- 未匹配的地址重定向到 `/`；业务分支自行添加所需路由。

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
- `npm test` 执行 `server/*.test.mjs`，覆盖重量精度、库存事务、品牌删除、旧数据迁移和网络时间；`npm run check` 执行类型检查和生产构建。

`node_modules/`、`dist/`、Umi 自动生成目录、`.tmp/`、`data/` 和 `release/` 不提交 Git。`data/` 保存本地数据库及备份，`release/` 保存本地测试包；公共启动脚本、`shared/` 和 `server/*.test.mjs` 属于源码。保留并同步更新 `package-lock.json`。
