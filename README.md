# Bangumi OAuth 服务器

简洁的第三方登录 Token 获取服务，专门用于 Bangumi OAuth 2.0 授权流程。

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

创建 `.env` 文件：

```bash
CLIENT_ID=your_bangumi_client_id
CLIENT_SECRET=your_bangumi_client_secret
FRONTEND_URL=http://localhost:3000
REDIRECT_URI=http://localhost:3001/api/callback
PORT=3001
NODE_ENV=development
```

### 3. 启动服务器

```bash
npm start
```

服务器将运行在 `http://localhost:3001`

## 📡 API 接口

### GET `/`

健康检查和服务信息

### GET `/api/login`

开始 OAuth 授权流程，重定向到 Bangumi 授权页面

### GET `/api/callback`

OAuth 回调接口，处理授权码并获取 token

- 成功：重定向到 `{FRONTEND_URL}/auth/success?token_data={tokenData}`
- 失败：重定向到 `{FRONTEND_URL}/auth/error?error={errorMsg}`

### GET `/api/me`

获取用户信息（代理接口）

- Headers: `Authorization: Bearer {access_token}`
- 或 Query: `?token={access_token}`

### POST `/api/verify-token`

验证 token 有效性

```json
{
  "access_token": "your_token"
}
```

## 🔧 前端集成

### 1. 开始授权

```javascript
// 重定向到后端开始授权
window.location.href = "http://localhost:3001/api/login";
```

### 2. 处理回调

```javascript
// 在 /auth/success 页面处理 token
const urlParams = new URLSearchParams(window.location.search);
const tokenDataStr = urlParams.get("token_data");

if (tokenDataStr) {
  const tokenData = JSON.parse(decodeURIComponent(tokenDataStr));

  // 保存到本地存储
  localStorage.setItem("bangumi_token", JSON.stringify(tokenData));

  console.log("Token 获取成功:", tokenData);
  // tokenData 包含:
  // - access_token: 访问令牌
  // - refresh_token: 刷新令牌
  // - user_id: 用户ID
  // - expires_at: 过期时间戳
  // - expires_in: 有效期（秒）
}
```

### 3. 使用 Token

```javascript
const tokenData = JSON.parse(localStorage.getItem("bangumi_token"));

if (tokenData && Date.now() < tokenData.expires_at) {
  // 方式1: 通过后端代理
  fetch("http://localhost:3001/api/me", {
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
    },
  });

  // 方式2: 直接调用 Bangumi API
  fetch("https://api.bgm.tv/v0/me", {
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
    },
  });
} else {
  // Token 过期，重新授权
  window.location.href = "http://localhost:3001/api/login";
}
```

## 🔒 安全特性

- ✅ CSRF 防护 (state 参数)
- ✅ 安全 Cookie 设置
- ✅ CORS 配置
- ✅ 请求超时处理
- ✅ 错误日志记录
- ✅ 输入验证

## 💡 设计优势

1. **无状态设计**: 不依赖数据库或持久化存储
2. **直接返回**: Token 直接传给前端，后端关闭也能用
3. **简洁高效**: 专注于 OAuth 流程，代码简洁
4. **错误处理**: 完善的错误处理和日志
5. **安全可靠**: 遵循 OAuth 2.0 安全最佳实践

## 🛠️ 环境要求

- Node.js >= 16
- 有效的 Bangumi OAuth 应用配置
