# editor-frontend-starter

基于 `C:\Users\wshh\Desktop\Cc\npm\frontend` 整理的新前端初始工程。保留 Umi Max 开发方式，原项目未修改。原业务页面、菜单接口、启动时登录请求和旧主题体系不迁入。

## 开始开发

使用 Node.js **24.15.0 或更高版本**（建议 Node 24 LTS）。进入本目录执行：

```bash
npm ci
npm run dev
```

开发命令会同时启动 Umi 页面和本地 SQLite 数据服务。按终端显示的地址打开页面，通常是 `http://localhost:8000`；数据服务使用 `http://127.0.0.1:4171`。

```bash
npm run setup         # 生成 Umi 临时类型和入口
npm run typecheck     # TypeScript 检查
npm run build         # 生产打包到 dist
npm run preview       # 预览生产产物
npm run serve:local   # 使用 dist 和本地 SQLite 服务运行
npm run format        # 格式化
npm run check         # 类型检查、生产构建
```

## 本地数据存储与部署

### 白糖重量与单位换算

品牌库存、出库和入库均直接录入重量，不设置每包重量或包装数量。添加品牌时可填写初始库存，填 0 只建品牌；大于 0 会同时保存一笔初始入库记录。两处库存调整入口均默认 **Kg**，可选吨、公斤、斤（市斤）、克，允许小数，实时显示换算结果；统计和列表统一以 kg 展示，并保留原录入数值及单位。侧边菜单“重量换算”打开独立页面（`/#/inventory/weight-conversion`），支持吨、公斤、斤、克实时互换及标签切换保留输入；顶部同名按钮保留快捷弹窗。

系统以整数毫克保存精确重量，最小精度 0.001 克。1 吨 = 1000 kg，1 kg = 2 斤 = 1000 克。出库重量不能超过已确认库存，所有单位统一换算后再比较和增减。

库存增减以服务端计算为准：前端提交原始重量字符串与单位，服务端重新换算成整数毫克，在事务内读取数据库当前库存、校验范围并保存库存和记录。前端换算只用于预览与表单检查，不会把计算后的余额写入数据库。例如 0.1 kg + 0.2 kg - 0.3 kg 对应 100000 + 200000 - 300000 毫克，结果严格为 0；低于毫克精度或超出安全整数范围时拒绝保存。

品牌不区分启用、停用状态，旧版本已停用的品牌也可以直接登记出入库。品牌仅在已确认库存为 0 时允许删除；库存未清空或重量单位待确认时，删除按钮置灰并提示原因。点击删除后需要二次确认，确认后会永久删除品牌、库存和该品牌全部历史变动记录。服务端会在同一事务中重新检查库存并删除数据，避免页面显示过期库存时误删。

计算精度核查：项目安装了 `decimal.js`，但当前业务代码未调用它。重量输入使用字符串，`shared/weight.mjs` 使用 BigInt 精确换算成整数毫克、汇总并生成十进制展示文本；库存增减使用安全整数并检查上限。图表 kg 数值和数据库兼容字段 `quantity` 使用 Number 换算，库存校验与统计以 `weight_mg` 为准。旧浏览器示例数据迁移中的库存重算仍使用 Number，因此不能声称所有历史路径都使用 Decimal 或精确十进制计算。

首次打开旧数据库会在 `data/backups` 下自动备份，再添加重量字段，不猜测旧数值的单位。有历史数值的品牌需要在“品牌管理 → 确认原单位”中选择原来使用的单位，再统一换算为 kg；确认前不能混入新的重量记录，旧日期不会改变。确认单位前也会再保存一份数据库备份。更新前先关闭旧版本，保留并复制完整 `data` 文件夹；不要让不同版本同时使用同一数据库。

重量回归检查：`node --test server/weight.test.mjs server/local-server.test.mjs`。

品牌、库存和变动记录由 `server/local-server.mjs` 写入项目根目录的 `data/inventory.sqlite`，三类数据分别存放在 `brands`、`stocks` 和 `inventory_changes` 表中。`data` 不会打进 `dist`，重新构建或替换前端资源不会覆盖本地数据。

开发时运行 `yarn start`（或 `npm run start`），会同时启动页面和本地数据服务。生产使用时先运行 `yarn build`，再运行 `yarn serve:local`，然后打开 `http://127.0.0.1:4171`。首次运行会自动创建 `data/inventory.sqlite`。

测试包中的 `start.cmd` 会在服务就绪后自动打开浏览器。生产服务默认尝试 4171，遇到占用时会依次尝试后续 20 个端口，并打开实际启动地址；不会终止已有开发服务。生产页面始终访问当前页面同源的数据接口，切换端口后仍读取本测试包自己的数据库。开发模式仍使用固定的本地数据服务端口，冲突时会显示明确提示。

在另一台电脑部署时，复制项目运行文件、`dist`、`server` 和 `package.json`，安装 Node.js 24.15+ 后执行 `npm ci`；如果要带上已有数据，一起复制 `data/inventory.sqlite`。也可以通过 `INVENTORY_DATA_DIR` 指定数据库所在文件夹，通过 `INVENTORY_PORT` 修改本地服务端口。

### 网络时间与当日统计

首页左侧显示北京时间当天登记的入库记录，右侧显示当天登记的出库记录；当日记录全部保留在列表中，超过卡片高度时可滚动查看。页面每 15 秒自动刷新数据和统计日期，重新切回窗口时也会刷新。其他页面的“今日”和“本月”统计使用相同的服务端日期。

首页、品牌管理、变动记录页面顶部会显示“今日日期”；添加品牌和两处库存登记弹窗会显示“本次登记日期”，均注明北京时间。保存成功后的提示使用服务端实际返回的登记日期，跨午夜保存时也能确认最终归属日期。日期由系统记录，不需要用户手动填写；未校时状态不能确认新增。

新增品牌、库存变动的登记时间由本地服务通过公共 NTP 服务器联网校准，统一使用北京时间（UTC+8）。校时成功后使用单调计时器继续计时，每 10 分钟重新校时，因此调整电脑日期、时间或时区不会改变本次运行的业务时间。默认服务器为 `ntp.aliyun.com`、`ntp1.aliyun.com`、`time.cloudflare.com`，需要网络允许 UDP 123；内网可用 `INVENTORY_NTP_SERVERS` 指定以英文逗号分隔的 NTP 服务器，端口可通过 `INVENTORY_NTP_PORT` 配置。

首次启动无法校时时，页面会提示并暂停新增品牌、登记库存变动，历史数据仍可查看；服务每 30 秒重试。本次运行已校时后暂时断网，可继续使用已校准的时间，最长 24 小时；超过后仍未重新校时则暂停新增。重启后需要重新联网校时，不会悄悄回退到可能错误的电脑时间。

网络时间功能不重写已有记录的时间。历史记录如果原本就使用了错误的电脑日期，需要确认实际日期后另行处理。重量功能升级会自动备份并添加重量字段，更新程序时保留原 `data` 文件夹。

时间功能回归检查：`node --test server/network-clock.test.mjs server/local-server.test.mjs`。

`config/routes.ts` 注册库存概览、变动记录、品牌管理和重量换算，使用 Umi Max 内置 Layout 生成菜单。导航采用与参考项目相同的混合布局：顶部应用栏、侧边菜单，以及内容区标签页。首页标签固定，业务标签可关闭；切换标签保留表单、筛选等页面状态，关闭后释放页面；菜单、标签和浏览器前进后退通过 Umi 路由同步。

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
| Vitest            | 5.1.2   |
| Prettier          | 3.10.1  |

TypeScript 保持 5.9.3，以兼容 Umi 4 工具链；不是 TypeScript 最新主版本。直接依赖固定版本，`package-lock.json` 锁定依赖树。

Umi Max 自带的部分内部插件仍有旧 peerDependencies 声明，因此 `.npmrc` 使用 `legacy-peer-deps=true`；并未将框架内部依赖一律强制覆盖到最新版。布局使用 Umi Max 内置 Layout 插件及其已有的 ProLayout 依赖，不单独添加依赖版本。

## 页面与公共组件

业务页面位于 `src/pages`，在 `config/routes.ts` 中配置路径、名称和图标；内容标签由 `src/components/NavigationTabs` 统一管理。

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
- `node --test server/*.test.mjs` 执行库存精度、品牌删除、旧数据迁移和网络时间回归测试；`npm run check` 执行类型检查和生产构建。

提交源码时不包含 `node_modules/`、`dist/`、Umi 自动生成目录、`.tmp/`、`data/` 和 `release/`。`.tmp/` 仅用于临时验证脚本和截图，可直接清理；`data/` 保存本地业务数据库及备份，`release/` 保存安装包与旧版数据备份，两者仅留在本机，不提交 Git。开发启动脚本、安装包启动模板和 `server/*.test.mjs` 属于源码，应保留。
