# 迁移与去重说明

## 边界

源目录是用户指定的 `C:\Users\wshh\Desktop\Cc\npm\frontend`，不是另一个假定存在的 editor-frontend。新目录是独立工程，不修改源目录。

`main` 现作为公共能力参考分支，仅注册参考首页，保留公共组件示例源码供接入时参考。原表格、配置、独立 404 占位页面及重量换算页面已清理，业务页面及菜单由各业务分支维护。公共布局、本地 SQLite、精确重量计算、网络时间与旧数据迁移能力从 `1130` 同步；重量计算工具、录入组件与换算弹窗继续保留。

## 清理内容

移除旧 `src/pages`、旧布局、菜单与权限业务、登录与用户配置启动流程、SSE、Electron/播调专属集成、旧模型/服务、旧 mock、缓存文件、播放器脚本、部署域名和内网代理。新工程不会启动即访问旧后端。

不迁移 `config/defaultSettings.ts`、`src/utils/theme.ts`、`src/utils/settings.ts`、`src/assets/theme`、`theme-blue-image`、`theme-red-image` 和旧 `global.less`。取消 URL/用户配置驱动的主题、字号与头部切换；保留组件结构尺寸样式，不设置品牌色和主题 token。

## 方法去重与修正

| 原位置 / 方法                                                    | 新实现 / 处理                                                          |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `getUrlParam`、`getParams`                                       | `utils/url.ts` 共享参数解析，缺失值分别保持 `''` 和 `null`            |
| `getUrlParams`、`getHashRequestUrl`                              | 合并读取 query/hash 参数或仅读取 hash 参数；删除同义别名               |
| `addUrlParams`、`updateUrl`                                      | 统一参数编码、覆盖、删除，保留 hash 路由和 history state               |
| `getCookies`、`getCookieVal` 中重复拆分                          | `utils/cookie.ts` 只实现一处解析，支持值中包含 `=`                     |
| session/local 的重复读写                                         | `createStorage` 工厂；旧函数入口委托同一实现                           |
| `debounce` 全局 timer、`throttle` 全局 flag                      | `utils/timing.ts` 统一使用 Lodash，每实例独立状态，支持 cancel         |
| `debouncedFn`                                                    | 保留旧“首次立即、末次补执行”语义，委托同一节流库                       |
| `addTime`、`minusTime`                                           | 共用秒数转换与格式化实现；删除重复别名                                 |
| 各处时间字符串拆解/补零                                          | `timeToSeconds`、`secondsFormatTime` 统一处理负数和超过 24 小时时长    |
| 手写 `deepCopy`                                                  | 导出 Lodash `cloneDeep`，避免重复维护                                  |
| `Array.prototype.treeTableFindIndex`                             | 改为纯函数 `findTreeIndex`，支持任意层级，取消原型污染                 |
| `NButton` 每次点击创建节流函数                                   | 每个按钮复用自己的节流实例，卸载时取消计时器                           |
| `DatePicker` 重复维护日期与时间输入                              | Ant Design 6 原生 DatePicker + Day.js                                  |
| `confirmModal`、`ModalConfirm` 的重复弹窗入口                    | 新代码使用 `App.useApp().modal`；不迁移两套旧实现                      |

不把不同语义的方法当作同义词。例如首次节流和末尾节流仍区分导出；原来的日期差、跨零点比较等未被自动改名为时长运算。未迁移的方法需按新业务需求补充，不能假定全部旧 API 已兼容。

新缓存前缀为 `editor-starter`，与原来的 `npm` 隔离。新存储统一 JSON 序列化，可以保留 `'123'` 与 `123`、`'false'` 与 `false` 的类型差异。

`@/utils` 是公共入口，按职责分为 `url`、`cookie`、`storage`、`timing`、`time` 等模块。`base` 仅保留 API 前缀、名称显示和文件大小格式化，不保留原内网主机与系统路径。

## 组件范围

保留并适配 13 个基础组件；`InlineSearch`、`ExpandedSearch`、`InlineSearchItem` 已整理为一套通用 `SearchForm`，支持扩展字段渲染。移除 `DndTable/old.tsx`、`oldStyle.less`、`vTable.tsx` 等未引用的历史备份；React 19 refs、Ant Design 6 API、按钮计时器和拖拽观察器清理已适配。

以下原目录虽然位于 components，但依赖旧业务与页面，未直接迁入：

- `Header`、`RightContent`、`ActionList`、`Login`：旧菜单、用户和主题逻辑。
- `CustomizeColumns`、`ChannelPeriodColumn`、`TransferModal`、`OperatorPeople*`：旧配置、组织、人员和后端持久化接口。表单 schema 已保留；上述系统专用选择器须由新页面经 `render` 接入。
- `DetailModal`、`LibraryModal`、`DrawerPanel`、`LibraryWarp`、`DetailWarp`、`ExportTxt`、`ExportRundow`、`ExcelExport`、`Upload`、`ChatDialog`：业务页面、旧播放器/上传/导出协议或服务依赖。
- `CKEditor`：原公共目录只有内核/插件，实际完整入口还在旧业务页面，并依赖 CKEditor 40 的 webpack 定制；未将这套旧版本引入新工程。若新项目需要编辑器，后续单独接入当前版本并迁移需要的插件。

保留组件的通用能力不等于已完成所有原系统功能的回归。高级跨表拖拽、复杂树表格、全部旧右键菜单配置与实际后端分页仍需结合新业务验收。示例使用本地数据，不触发后端请求。

## 版本与验证约束

Umi Max 与 Ant Design 等直接业务依赖使用查询到的当前稳定版；Umi 自带的内部依赖按框架依赖树保留。TypeScript 5.9.3 是兼容性选择，不宣称全部工具都为最新主版本。`.npmrc` 的 legacy peer 配置用于兼容框架内部旧版本 peer 声明。

自动化环境下 Umi 原生 prepare 扫描器报上级目录 `Access is denied`。为检查应用代码，验证时临时跳过 prepare，Webpack 打包成功；临时插件已删除。默认初始化与构建请在普通终端运行复核。类型检查、17 项测试和已生成生产包的页面交互均已验证。
