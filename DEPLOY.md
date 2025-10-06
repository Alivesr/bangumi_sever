# 🚀 部署指南

## 方案 1: Vercel 部署（推荐）

### 1. 准备工作

```bash
# 1. 安装 Vercel CLI
npm i -g vercel

# 2. 登录 Vercel
vercel login
```

### 2. 部署

```bash
# 在项目根目录执行
vercel

# 按提示配置：
# - 项目名称: bangumi-oauth-server
# - 是否覆盖: N
# - 目录: ./
# - 是否修改设置: N
```

### 3. 配置环境变量

在 Vercel 控制台设置环境变量：

```bash
CLIENT_ID=your_bangumi_client_id
CLIENT_SECRET=your_bangumi_client_secret
FRONTEND_URL=https://your-frontend-domain.com
REDIRECT_URI=https://your-vercel-app.vercel.app/api/callback
NODE_ENV=production
```

### 4. 更新 Bangumi 应用设置

在 Bangumi 开发者后台更新回调地址：

```
https://your-vercel-app.vercel.app/api/callback
```

---

## 方案 2: Railway 部署

### 1. 连接 GitHub

1. 将代码推送到 GitHub
2. 访问 [Railway](https://railway.app)
3. 连接 GitHub 仓库

### 2. 配置环境变量

在 Railway 项目设置中添加：

```bash
CLIENT_ID=your_bangumi_client_id
CLIENT_SECRET=your_bangumi_client_secret
FRONTEND_URL=https://your-frontend-domain.com
REDIRECT_URI=https://your-app.railway.app/api/callback
NODE_ENV=production
```

---

## 方案 3: VPS 部署

### 1. 服务器准备

```bash
# 安装 Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# 安装 PM2（进程管理）
sudo npm install -g pm2
```

### 2. 部署代码

```bash
# 克隆代码
git clone your-repo-url
cd bangumi_sever

# 安装依赖
npm install

# 配置环境变量
cp .env.example .env
nano .env  # 编辑环境变量
```

### 3. 启动服务

```bash
# 使用 PM2 启动
pm2 start app.js --name "bangumi-oauth"

# 设置开机自启
pm2 startup
pm2 save

# 查看状态
pm2 status
```

### 4. 配置 Nginx（可选）

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

## 🔧 环境变量说明

| 变量名          | 必需 | 说明             | 示例                                    |
| --------------- | ---- | ---------------- | --------------------------------------- |
| `CLIENT_ID`     | ✅   | Bangumi 应用 ID  | `your_client_id`                        |
| `CLIENT_SECRET` | ✅   | Bangumi 应用密钥 | `your_client_secret`                    |
| `FRONTEND_URL`  | ✅   | 前端地址         | `https://your-app.com`                  |
| `REDIRECT_URI`  | ✅   | 回调地址         | `https://api.your-app.com/api/callback` |
| `NODE_ENV`      | ❌   | 环境模式         | `production`                            |
| `PORT`          | ❌   | 端口号           | `3000`                                  |

---

## 🎯 推荐部署流程

1. **开发阶段**: 本地测试
2. **测试阶段**: Vercel 免费部署
3. **生产阶段**: 根据需求选择平台

## 📝 注意事项

1. **HTTPS 必须**: 生产环境必须使用 HTTPS
2. **CORS 配置**: 确保 `FRONTEND_URL` 正确
3. **回调地址**: 必须在 Bangumi 后台配置
4. **文件存储**: `refresh_tokens.json` 在无状态部署中会丢失，建议使用数据库

## 🔍 故障排除

### 常见问题

1. **CORS 错误**: 检查 `FRONTEND_URL` 配置
2. **回调失败**: 检查 `REDIRECT_URI` 是否与 Bangumi 后台一致
3. **Token 丢失**: 检查文件权限和存储路径

### 日志查看

```bash
# Vercel
vercel logs

# Railway
在控制台查看日志

# VPS + PM2
pm2 logs bangumi-oauth
```
