@/Users/yaotutu/.codex/RTK.md

# Sync Message V2 开发指南

## 项目用途

本项目与短信同步客户端配合使用，用于把收到的短信验证码同步给持有卡密的用户。例如，商家出售一个需要短信验证码才能登录的产品，买家会收到一个卡密，并通过卡密页面查看对应的验证码。

1. 商家为卡密关联一个模板，由模板规则定义如何匹配和处理短信。
2. 买家首次打开卡密页面后，再触发产品的登录验证码。客户端收到短信后，通过 Webhook 将短信同步到本系统。
3. 系统查找卡密启用后收到的候选短信，并按关联模板处理。匹配成功后将这条短信绑定到卡密，页面优先展示从中提取的验证码。

数据模型允许卡密没有关联模板。修改卡密查询时需兼顾已有无模板卡密的处理流程。

`dev` 还支持邮箱绑定和邮件卡密。邮件通过 `/api/webhook/mail` 进入同一张消息表，消息列表通过 `sourceType` 区分 `SMS` 和 `EMAIL`。修改共用入库逻辑时，需同时验证两种消息来源。

## 代码位置

项目使用 Next.js App Router、React、Ant Design、Zustand、Prisma 和 SQLite。

| 路径 | 职责 |
| --- | --- |
| `src/app/` | 首页、用户后台、管理员后台、模板管理和卡密查看页 |
| `src/app/api/` | Webhook、用户、管理员和公开查询的 Route Handlers |
| `src/components/` | 跨页面组件 |
| `src/lib/services/` | 认证和业务逻辑，模板规则处理入口为 `messageProcessor.js` |
| `src/lib/db/`、`prisma/` | Prisma 数据访问、SQLite 模型、迁移和种子数据 |
| `src/lib/utils/`、`src/config/` | API 客户端、类型转换和应用配置 |
| `test/`、`docs/` | 独立验证脚本和接口文档 |

## 开发约定

- 前端统一使用 Ant Design 默认主题及语义色。使用 CSS Modules 或共用布局类处理排版。修改现有文件时沿用其 JS 或 TS 写法。跨页面组件优先复用 `src/components/` 中的实现，页面专用组件放在对应页面目录。
- 表单、筛选和弹窗状态由页面或组件管理。可从路由或已有数据得出的值直接计算。Zustand 留给需要跨路由共享且有独立生命周期的客户端状态。
- 客户端请求复用 `src/lib/utils/api-client.ts` 中的 `userApi`、`adminApi` 或 `apiRequest`。服务端认证复用 `src/lib/services/auth.js`，模板接口在验证登录后按账号归属读写。模板页的教学示例只用于预填表单，每个模板保存后归创建账号所有。
- API 使用 `route.js` 或 `route.ts`，按 HTTP 方法命名导出。修改接口时保留调用方依赖的认证方式、参数、状态码和响应字段。涉及外部调用契约的变更同步更新 `docs/` 中对应的接口文档。
- 业务逻辑放在 `src/lib/services/`，数据库访问放在 `src/lib/db/`，复用 `src/lib/db/index.js` 的 Prisma 实例。修改数据模型时一并检查迁移和旧数据兼容性。处理 `BigInt` 时间戳、JSON 序列化或有效期时，检查并复用 `src/lib/utils/type-conversion.js` 中适用的函数。
- 新增或修改业务功能时，只要能端到端验证，就补充覆盖正常流程和相关异常状态的回归用例。可通过页面操作完成的流程用 Chromium 从真实界面走通。客户端转发和 Webhook 等流程通过真实 HTTP 接口和隔离数据库验证。全量测试脚本须包含这些用例。

## 本地运行和验证

1. 使用 Node.js 22.18+（22.x）或 24+，通过 `npm ci` 按锁文件安装依赖。
2. 将 `env.example` 复制为 `.env`，填入本地开发配置，确认 `DATABASE_URL` 指向本地 SQLite。执行 `npm run init-db` 应用迁移并写入种子数据。
3. 执行 `npm run dev`，默认访问 `http://localhost:3000`。可用 `PORT=8080 npm run dev` 指定端口。
4. 每次改动后运行 `npm run test:all`，确认工具函数、迁移、API、模拟转发和 Chromium 测试全部通过。首次运行需要 `npx playwright install chromium`。排查单项时可运行对应的测试命令，原有 `test/` 脚本可按需手动执行。
5. 用 `npm run build` 检查生产构建。构建配置会忽略 TypeScript 错误，涉及类型的改动应另外执行 `npx tsc --noEmit`。交付时说明实际运行的检查和遇到的阻塞。

使用本地测试数据验证消息和权限流程。提交中不得包含真实账号、卡密、Webhook 密钥、短信内容、本地 `.env` 或 SQLite 数据库文件。

## Git 提交与推送

- 用户要求提交代码时，成功创建提交后立即把当前分支推送到其上游远端，并确认推送结果。用户明确要求仅本地提交时，按本次要求执行。
- 当前分支没有上游且目标远端明确时，推送同名分支并设置上游。目标远端不明确、没有可用远端或推送被拒绝时，说明实际阻塞原因。禁止强制推送。
- 涉及多个仓库时，对本次创建了提交的每个仓库分别执行并核验推送。
