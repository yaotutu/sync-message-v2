## 本地初始化

1. 执行 `npm ci` 安装依赖。
2. 将 `env.example` 复制为 `.env`，填写本地开发配置，并将 `DATABASE_URL` 指向本地 SQLite。
3. 对新数据库运行 `npm run init-db`，应用迁移并写入种子数据。
4. 运行 `npm run dev` 启动项目。

如果已有 SQLite 数据库，先复制数据库，再在副本上检查表结构和 `_prisma_migrations`。迁移基线对应接入邮件前的 `main` 数据模型。已有数据库需要按其实际表结构核对迁移历史后再升级。

Prisma 7 通过 SQLite 驱动连接数据库。已有的相对地址仍以 `prisma/` 为基准，例如 `file:./database.db` 指向 `prisma/database.db`。`npm run build` 会先生成 Prisma Client。

## 回归测试

使用 Node.js 22.18+（22.x）或 24+。每次改动后运行 `npm run test:all`，一次执行工具函数、SQLite 迁移、真实 Next.js API、短信和邮件模拟转发，以及 Chromium 浏览器测试。首次运行前执行 `npx playwright install chromium`。

完整套件依次运行各组测试，最后汇总结果，任一用例失败都会返回非零退出码。排查单项时也可以运行 `npm test` 或 `npm run test:browser`。

测试使用临时 SQLite 数据库、测试账号和系统分配的本机端口。不需要配置 `.env` 或提前启动服务。`test/regression/` 是自动回归套件，`test/` 下原有的独立脚本仍可用于手工排查。

浏览器测试会先构建隔离的应用，再运行买家取码、复制和过期提示，商家创建模板、绑定邮箱、生成及清理卡密、筛选收件箱，以及管理员创建账号和授予模板权限。短信和邮件由测试通过 Webhook 投递，商家与买家的操作在独立浏览器会话中执行。

### 模拟客户端转发

- `npm run test:client:sms` 读取应用生成的客户端配置，填入测试短信，再请求 `/api/webhook`。
- `npm run test:client:email` 绑定测试邮箱，再模拟邮件转发端请求 `/api/webhook/mail`。
- `npm run test:client` 一次跑完两种模拟场景。`npm run test:all` 也包含这两项。

两项测试都会启动本地服务、创建临时数据库和卡密，然后验证消息入库、模板匹配和卡密绑定。运行时只需要项目依赖。

## 启动端口说明
- 默认端口为 3000。
- 可通过设置环境变量 PORT 来自定义端口。
- 例如：

```bash
# 使用默认端口 3000
npm run dev

# 使用自定义端口 8080
PORT=8080 npm run dev
```

Next.js 会自动识别 PORT 环境变量，无需额外配置。

## PM2 部署管理

### 安装 PM2
```bash
npm install -g pm2
```

### 构建项目
```bash
npm run build
```

### 环境变量配置
PM2 会自动加载项目根目录下的 `.env` 文件。确保你的 `.env` 文件包含必要的环境变量：

```bash
# 复制环境变量模板
cp env.example .env

# 编辑 .env 文件，配置必要的环境变量
# 例如：DATABASE_URL, ADMIN_PASSWORD 等
```

### 使用 PM2 启动项目

#### 开发环境
```bash
# 启动开发环境
pm2 start ecosystem.config.js

# 启动开发环境并指定端口
PORT=8080 pm2 start ecosystem.config.js
```

#### 生产环境
```bash
# 启动生产环境
pm2 start ecosystem.config.js --env production

# 启动生产环境并指定端口
PORT=8080 pm2 start ecosystem.config.js --env production
```

### PM2 常用命令
```bash
# 查看应用状态
pm2 status

# 查看日志
pm2 logs sync-message-v2

# 重启应用
pm2 restart sync-message-v2

# 停止应用
pm2 stop sync-message-v2

# 删除应用
pm2 delete sync-message-v2

# 监控应用
pm2 monit
```

### 自定义端口
可以通过环境变量设置端口：
```bash
# 设置端口为 8080
PORT=8080 pm2 start ecosystem.config.js

# 或者修改 ecosystem.config.js 中的 PORT 值
```

### 环境变量优先级
PM2 加载环境变量的优先级（从高到低）：
1. 命令行传入的环境变量：`PORT=8080 pm2 start ecosystem.config.js`
2. `ecosystem.config.js` 中 `env` 或 `env_production` 配置的环境变量
3. `.env` 文件中的环境变量
4. 系统环境变量

### 日志文件
PM2 会将日志输出到以下文件：
- `./logs/out.log` - 标准输出日志
- `./logs/err.log` - 错误日志  
- `./logs/combined.log` - 合并日志
