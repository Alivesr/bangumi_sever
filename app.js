import express from "express";
import axios from "axios";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import crypto from "crypto";
import cors from "cors";
import fs from "fs";

dotenv.config();

const app = express();

// 中间件配置
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json());

// 环境变量
const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";
const REDIRECT_URI =
  process.env.REDIRECT_URI || "http://localhost:3001/api/callback";
const PORT = process.env.PORT || 3000;

// 验证必要的环境变量
if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("❌ 缺少必要的环境变量: CLIENT_ID, CLIENT_SECRET");
  process.exit(1);
}

// 简单的 refresh token 存储工具
const REFRESH_TOKEN_FILE = "refresh_tokens.json";

function saveRefreshToken(sessionId, data) {
  try {
    let store = {};
    if (fs.existsSync(REFRESH_TOKEN_FILE)) {
      store = JSON.parse(fs.readFileSync(REFRESH_TOKEN_FILE, "utf8"));
    }
    store[sessionId] = data;
    fs.writeFileSync(REFRESH_TOKEN_FILE, JSON.stringify(store, null, 2));
    return true;
  } catch (error) {
    console.warn("⚠️ 保存 refresh_token 失败:", error.message);
    return false;
  }
}

function getRefreshToken(sessionId) {
  try {
    if (!fs.existsSync(REFRESH_TOKEN_FILE)) return null;
    const store = JSON.parse(fs.readFileSync(REFRESH_TOKEN_FILE, "utf8"));
    return store[sessionId] || null;
  } catch (error) {
    console.error("❌ 读取 refresh_token 失败:", error.message);
    return null;
  }
}

console.log("🚀 服务器配置:");
console.log(`   CLIENT_ID: ${CLIENT_ID ? "✅" : "❌"}`);
console.log(`   FRONTEND_URL: ${FRONTEND_URL}`);
console.log(`   REDIRECT_URI: ${REDIRECT_URI}`);

// 路由: 健康检查
app.get("/", (req, res) => {
  res.json({
    service: "Bangumi OAuth Server",
    status: "running",
    endpoints: {
      login: "/api/login",
      callback: "/api/callback",
      verifyToken: "/api/verify-token",
      refreshToken: "/api/refresh-token",
    },
  });
});

// 路由1: 开始 OAuth 授权
app.get("/api/login", (req, res) => {
  try {
    // 生成防 CSRF 的 state 参数
    const state = crypto.randomBytes(16).toString("hex");

    // 设置安全的 Cookie
    res.cookie("oauth_state", state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 10 * 60 * 1000, // 10分钟过期
    });

    // 构建授权 URL
    const params = new URLSearchParams({
      client_id: CLIENT_ID,
      response_type: "code",
      redirect_uri: REDIRECT_URI,
      state: state,
    });

    const authorizeUrl = `https://bgm.tv/oauth/authorize?${params.toString()}`;

    console.log(`🔐 用户开始授权，重定向到: ${authorizeUrl}`);
    res.redirect(authorizeUrl);
  } catch (error) {
    console.error("❌ 授权重定向失败:", error);
    res.status(500).json({ error: "授权失败" });
  }
});

// 路由2: OAuth 回调处理
app.get("/api/callback", async (req, res) => {
  try {
    const { code, state } = req.query;
    const savedState = req.cookies.oauth_state;

    // 验证参数
    if (!code) {
      return res.status(400).json({ error: "缺少授权码" });
    }

    if (state !== savedState) {
      console.warn("⚠️ State 验证失败:", {
        received: state,
        expected: savedState,
      });
      return res.status(400).json({ error: "状态验证失败" });
    }

    console.log("✅ 收到授权码，开始换取 token...");

    // 换取 Access Token
    const tokenResponse = await axios.post(
      "https://bgm.tv/oauth/access_token",
      {
        grant_type: "authorization_code",
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        code: code,
        redirect_uri: REDIRECT_URI,
        state: state,
      },
      {
        headers: { "Content-Type": "application/json" },
        timeout: 10000, // 10秒超时
      }
    );

    const { access_token, refresh_token, user_id } = tokenResponse.data;

    if (!access_token) {
      throw new Error("未收到有效的 access_token");
    }

    console.log(`🎉 Token 获取成功，用户ID: ${user_id}`);

    // 清除 state cookie
    res.clearCookie("oauth_state");

    // 计算过期时间 (7天)
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;

    // 生成会话ID并安全存储 refresh_token
    const sessionId = crypto.randomBytes(16).toString("hex");
    saveRefreshToken(sessionId, {
      refresh_token: refresh_token || null,
      user_id,
      created_at: Date.now(),
      expires_at: expiresAt,
    });

    // 只把 access_token 和基本信息传给前端
    const tokenData = {
      access_token,
      user_id,
      expires_at: expiresAt,
      expires_in: 7 * 24 * 60 * 60, // 秒数
      session_id: sessionId, // 用于刷新时识别
    };

    // URL 编码后传递给前端
    const encodedTokenData = encodeURIComponent(JSON.stringify(tokenData));
    const redirectUrl = `${FRONTEND_URL}/auth/success?token_data=${encodedTokenData}`;
    console.log(redirectUrl);

    console.log(`🔄 重定向到前端: ${FRONTEND_URL}/auth/success`);
    res.redirect(redirectUrl);
  } catch (error) {
    console.error("❌ Token 获取失败:", error.message);

    // 重定向到前端错误页面
    const errorMsg = encodeURIComponent(
      error.response?.data?.error || error.message || "授权失败"
    );
    res.redirect(`${FRONTEND_URL}/auth/error?error=${errorMsg}`);
  }
});

// 路由3: Token 验证接口
app.post("/api/verify-token", async (req, res) => {
  try {
    const { access_token } = req.body;

    if (!access_token) {
      return res.status(400).json({ error: "缺少 access_token" });
    }

    // 通过调用用户信息接口验证 token
    const response = await axios.get("https://api.bgm.tv/v0/me", {
      headers: { Authorization: `Bearer ${access_token}` },
      timeout: 5000,
    });

    res.json({
      valid: true,
      user_id: response.data.id,
      username: response.data.username,
    });
  } catch (error) {
    res.json({
      valid: false,
      error: error.response?.status === 401 ? "token已过期" : "验证失败",
    });
  }
});

// 路由4: 刷新 Token
app.post("/api/refresh-token", async (req, res) => {
  try {
    const { session_id } = req.body;

    if (!session_id) {
      return res.status(400).json({ error: "缺少 session_id" });
    }

    // 获取存储的 refresh_token
    const sessionData = getRefreshToken(session_id);
    if (!sessionData || !sessionData.refresh_token) {
      return res
        .status(404)
        .json({ error: "无效的 session_id 或 refresh_token 已过期" });
    }

    const refresh_token = sessionData.refresh_token;

    console.log("🔄 刷新 Token...");

    // 使用 refresh_token 获取新的 access_token
    const tokenResponse = await axios.post(
      "https://bgm.tv/oauth/access_token",
      {
        grant_type: "refresh_token",
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        refresh_token: refresh_token,
        redirect_uri: REDIRECT_URI,
      },
      {
        headers: { "Content-Type": "application/json" },
        timeout: 10000,
      }
    );

    const { access_token, refresh_token: new_refresh_token } =
      tokenResponse.data;

    if (!access_token) {
      throw new Error("未收到有效的 access_token");
    }

    console.log("✅ Token 刷新成功");

    // 更新存储的 refresh_token
    if (new_refresh_token) {
      sessionData.refresh_token = new_refresh_token;
      saveRefreshToken(session_id, sessionData);
    }

    // 计算新的过期时间 (7天)
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;

    const newTokenData = {
      access_token,
      user_id: sessionData.user_id,
      expires_at: expiresAt,
      expires_in: 7 * 24 * 60 * 60,
      session_id: session_id, // 保持相同的 session_id
    };

    res.json(newTokenData);
  } catch (error) {
    console.error("❌ Token 刷新失败:", error.message);

    if (error.response?.status === 400) {
      res.status(400).json({ error: "refresh_token 无效或已过期" });
    } else {
      res.status(500).json({
        error: "Token 刷新失败",
        details: error.response?.data || error.message,
      });
    }
  }
});

// 错误处理中间件
app.use((err, req, res, next) => {
  console.error("💥 服务器错误:", err);
  res.status(500).json({ error: "服务器内部错误" });
});

// 404 处理
app.use((req, res) => {
  res.status(404).json({ error: "接口不存在" });
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`🌟 Bangumi OAuth 服务器运行在 http://localhost:${PORT}`);
  console.log(`📖 API 文档: http://localhost:${PORT}`);
});

export default app;
