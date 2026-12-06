# 知因 Questionverse

> 一个问题，不止一个答案。探索问题背后的世界。

知因是一个面向知乎社区的问题探索博物馆。它把散落的问题、回答、观点和分歧组织成一条可操作的探索路径，帮助用户理解一个问题为什么值得追问、不同观点分别在什么条件下成立，以及讨论如何随时间和环境变化。

[在线体验](https://zhiyin-questionverse-team.netlify.app/)

## 为什么做知因

普通问答通常把一个复杂问题压缩成一段总结。知因保留问题背后的结构：

- 真实知乎来源，包括标题、作者、发布时间、摘要和原文链接。
- 从观点速览到重新认识的六阶段探索，而不是一次性给出结论。
- 观点形成的历史、时代变化、影响因素和分歧条件。
- 用户判断、AI 整理、策展分析与知乎原文的明确边界。
- 可收藏、可关注、可复查的探索记录与来源快照。

## 核心体验

```text
发现或搜索问题
  -> 读取真实知乎来源
  -> 观点速览
  -> 时光机
  -> 时代回声
  -> 成因探索
  -> 观点碰撞
  -> 重新认识
  -> 个人探索记录 / 关注后续变化
```

六阶段均为独立页面：

| 阶段 | 作用 |
| --- | --- |
| 观点速览 | 对照当前来源中的主要观点、讨论焦点和可比较分歧 |
| 时光机 | 根据来源发布时间回到观点形成的时间现场 |
| 时代回声 | 呈现同期表达、资料档案与仍需核验的历史留白 |
| 成因探索 | 从当前来源提取技术、制度、环境、责任等影响因素及其关系 |
| 观点碰撞 | 选择两条真实观点，比较共同点、分歧、依据和适用条件 |
| 重新认识 | 汇聚本轮探索，让用户形成并保存自己的判断 |

## 功能概览

- 深空宇宙任意门首页、六大长期主题与实时知乎热榜。
- 任意问题的知乎实时搜索、来源筛选、相关问题和流式 AI 解读。
- 72 个正式主题问题与来源驱动的问题探索入口。
- 支持桌面和手机的六阶段空间化交互与统一阶段导航。
- 问题关注、来源变化快照、收藏、个人观点和探索记录。
- 知乎 OAuth 登录、服务端会话、加密 Token 存储和退出登录。
- 完成完整探索后进入粒子成长树，记录个人认知轨迹。
- 对鉴权、限流、额度、超时、空结果、无变化和失败状态分别建模。
- 支持键盘操作与减少动态效果偏好。

## 技术架构

```text
Next.js App Router
  ├─ app/                 页面、Route Handler、探索阶段组件
  ├─ lib/                 知乎接入、搜索排序、探索模型、快照与数据服务
  ├─ public/              Trea 场景、星球与复古博物馆静态资源
  ├─ supabase/            数据库迁移
  ├─ netlify/             Edge 限流与部署配置
  └─ scripts/             纯函数、浏览器、真实接口与回归验收
```

主要技术：

- Next.js 16、React 19、TypeScript
- Tailwind CSS 与原生 CSS 场景样式
- Three.js / Canvas 空间交互
- Supabase 关注、来源与探索记录
- 知乎开放平台搜索、问题发现与直答接口
- Netlify 部署与 Edge Function 限流

## 数据可信度

知因不会用生成内容冒充知乎原文：

- 来源摘要和 AI 整理在界面中分区展示。
- 没有真实来源的观点不进入正式探索链路。
- 赞同数只表示单条来源在检索时的状态，不代表平台整体民意。
- 成因关系必须能回到当前话题的来源与原文。
- 历史资料不足时显示资料边界，不补写新闻、人物或事件。
- 接口失败、限流、额度耗尽、空结果和“成功但无变化”分别显示。

## 本地运行

需要 Node.js 20.9 或更高版本。

```powershell
npm install
npm run dev
```

打开 <http://localhost:3000>。

复制 `.env.example` 为 `.env.local`，按需配置：

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
ZHIHU_ACCESS_SECRET
```

所有凭证只放在服务端环境变量中。不要提交 `.env.local`、访问令牌或 Service Role Key。

### 知乎 OAuth 登录

在知乎黑客松项目页登记以下回调地址：

```text
https://zhiyin-questionverse-team.netlify.app/api/auth/zhihu/callback
```

然后在服务端环境配置：

```text
ZHIHU_OAUTH_APP_ID=
ZHIHU_OAUTH_APP_KEY=
ZHIHU_OAUTH_REDIRECT_URI=https://zhiyin-questionverse-team.netlify.app/api/auth/zhihu/callback
ZHIHU_OAUTH_TOKEN_ENCRYPTION_KEY=
```

App ID 和 App Key 在项目广场发布作品后，通过“编辑项目 → 查看分配的三方应用的 App id 和 key”领取。用于验收的知乎账号必须绑定手机号并完成实名认证。

`ZHIHU_OAUTH_TOKEN_ENCRYPTION_KEY` 可使用 32 字节随机值：

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

登录使用知乎授权码模式。浏览器只持有 `HttpOnly` 应用会话 Cookie；App Key
和知乎 OAuth Token 只进入服务端，Token 在 Supabase 中使用 AES-256-GCM
加密。上线前需先执行 `supabase/migrations/004_zhihu_oauth.sql`。

知乎当前回调协议可能不返回 `state`。实现会在知乎返回时严格校验，并使用
短时、单次、绑定浏览器的登录尝试记录；如果平台后续支持 `state`，应将其
升级为强制校验。

健康检查：

```text
GET /api/health
```

## 构建与验收

```powershell
npm run lint
npx tsc --noEmit
npm run build
```

仓库中的 `scripts/` 同时保留了搜索排序、知乎接口协议、六阶段模型、桌面/手机布局和来源身份隔离等验收脚本。

## 部署

Netlify 需要配置以下环境变量：

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ZHIHU_ACCESS_SECRET`

部署配置见 `netlify.toml`。Edge Function 对搜索、热榜、探索数据、关注和 AI 接口分别限流。

## 当前边界

- 搜索结果反映本次接口返回，不等同于知乎全站意见分布。
- 观点级变化比较仍在扩展，目前快照比较主要覆盖来源集合和内容指纹。
- 作者级关注、完整推送和社交互动不在当前版本范围内。
- 部分精编展厅仍保留策展关系数据，尚未全部迁移到 Supabase。

## 项目背景

本项目参加知乎黑客松 S3「湾区共创季」，目标赛道为「AI x 知识与探索」。
