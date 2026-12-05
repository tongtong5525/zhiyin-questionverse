# 知乎搜索系统第四阶段报告：知乎直答 Agent 与真实流式输出

日期：2026-11-25  
状态：第四阶段已通过独立审核；本机实现、mock 上游端到端、浏览器验收和后续真实成功 SSE 证据均已完成，未部署。实施阶段第一次真实联调返回 HTTP 502 `NETWORK_ERROR`；后续独立第四阶段审核已完成一次真实 `zhida-agent` 成功 SSE，两个事实分别保留。

## 1. 本阶段范围

本轮只完成原始任务“五、第四阶段：接入知乎直答 Agent”：

- 服务端接入 `POST https://developer.zhihu.com/v1/chat/completions`；
- 提供快速、深度思考、智能探索三模式，默认只调用一个 `zhida-agent`；
- 用户主动点击后才调用，AI 区域与真实知乎来源独立；
- 真正解析并代理 `text/event-stream`；
- 前端 SSE 增量渲染、取消、旧流隔离与缓存状态；
- 免费额度预检、短 TTL 额度缓存、完整回答缓存和 in-flight 防重复；
- 鉴权、额度、限流、网络、超时、流错误、非法参数和取消状态；
- Netlify edge guard 直答 POST 限流；
- mock、浏览器、前三阶段回归、真实单次联调和数据库只读核对。

第四阶段已通过独立审核；真实成功 SSE 见后续审核补录。本阶段没有进入第五阶段总整合或全部五词最终验收，也没有部署。

## 2. 修改文件

新增：

- `lib/zhida-types.ts`
- `lib/sse-events.ts`
- `lib/zhida-service.ts`
- `app/api/zhihu/zhida/route.ts`
- `app/components/live-zhida-interpretation.tsx`
- `scripts/verify-phase-four-zhida.cjs`
- `scripts/mock-zhida-upstream.cjs`
- `scripts/verify-phase-four-browser.cjs`
- `scripts/probe-phase-four-real-once.cjs`
- `PHASE_FOUR_ZHIDA_STREAMING_REPORT.md`
- `shots/phase-four-zhida-1440.png`
- `shots/phase-four-zhida-390.png`

修改：

- `lib/ttl-inflight-cache.ts`
- `lib/search-ranking.ts`
- `app/components/live-search-experience.tsx`
- `app/globals.css`
- `netlify/edge-functions/api-guard.ts`
- `scripts/verify-phase-two-browser.cjs`
- `scripts/verify-phase-three-browser.cjs`
- `PROJECT_CONTEXT.md`

## 3. API 协议

浏览器只调用本站：

```http
POST /api/zhihu/zhida
Content-Type: application/json
```

请求体：

```json
{
  "query": "机器学习",
  "model": "zhida-agent",
  "questionId": "00040f81-cab7-4366-b2cc-ce68120c7f5e"
}
```

约束：

- `query` 为 2–100 字；
- `model` 只接受 `zhida-fast-1p5`、`zhida-thinking-1p5`、`zhida-agent`；
- 缺省模型为 `zhida-agent`；
- 可选 `questionId` 只作问题上下文，拒绝未知请求字段；
- Access Secret 不进入请求体、客户端 bundle、日志或响应。

服务端对知乎只发送正式支持的三个业务字段：

```json
{
  "model": "zhida-agent",
  "messages": [
    {
      "role": "user",
      "content": "围绕定义、原理、关键概念、方法、应用、区别和后续问题进行解释……"
    }
  ],
  "stream": true
}
```

请求头仅由服务端加入 Bearer Access Secret、秒级 `X-Request-Timestamp`、JSON 和 SSE Accept 头。

Route Handler 的成功响应为：

```http
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-store, no-transform
X-Accel-Buffering: no
```

命名事件：

- `meta`：请求编号、模型、query、首次生成或缓存命中；
- `reasoning`：`delta.reasoning_content`；
- `delta`：`delta.content`；
- `done`：结束原因、缓存状态、耗时和完成时间；
- `error`：独立错误码、可读信息、请求编号、额度和“是否已有部分内容”。

心跳注释 `: keep-alive` 会原样转发。客户端取消会经由 `request.signal` 和流 `cancel()` 中止上游连接。

## 4. SSE 解析与真流式

服务端使用增量 SSE 解析器处理：

- 任意网络分块边界，包括一行 JSON 或一个中文 UTF-8 字符被拆开；
- 心跳注释；
- `delta.content`；
- `delta.reasoning_content`；
- `finish_reason`；
- `[DONE]`；
- 流中 `error`；
- 有 `finish_reason=stop` 但没有 `[DONE]` 的容错完成；
- 既无结束原因也无 `[DONE]` 的 `STREAM_INCOMPLETE`；
- 没有最终内容时的 `EMPTY_RESPONSE`。

Next.js 16 Route Handler 返回 `ReadableStream`，不会先读完上游回答再返回。mock 端到端浏览器测试中：

- 主动点击前本站直答请求数：0；
- 主动点击前 mock 上游直答调用数：0；
- 首字出现到完成：约 890 ms；
- 完整回答：1465 字；
- 完成前后均逐块更新 DOM，不是整段一次性出现。

服务端纯流最终复跑中首字约 27 ms、完成约 151 ms，同样断言首字明显早于结束。

## 5. 用户交互与可信度

搜索页保持原有结构。AI 区域位于真实来源和“相关知乎问题”之后，是独立的“AI 知识解读”面板：

- 默认状态不发起请求；
- 用户点击“AI 帮我理解这个知识”才开始；
- 三模式单选，请求中禁用模式切换和重复提交；
- 请求中提供“取消本次生成”；
- 显示等待首字、生成中、完成、失败、取消和缓存状态；
- 长文在可聚焦、可滚动区域完整保留，不截断；
- 取消或流中断时保留已收到片段，但不当作完整回答；
- 模式切换会清空旧面板；query/ID 变化通过组件 key 和 AbortController 隔离旧流；
- 旧流的异步回调在写入前校验当前请求 key，不能写入新问题/新模式面板。

AI 区域固定标注：

- 知乎直答生成内容；
- 独立 AI 区域 · 非知乎原文；
- “AI 生成内容，尚未提供结构化可核验引用；请结合上方真实知乎原文核验。”

页面不生成 citations、references 或引用链接，不把 AI 内容计入普通来源筛选、数量或快照。

## 6. 额度、缓存与并发

额度：

- 使用免费 `GET /api/v1/quota?APIIDs=zhida_openai` 预检；
- 额度缓存 TTL 15 秒，容量 4，并有 in-flight 合并；
- `RemainingQuota=0` 时在发上游业务请求前返回 `QUOTA_EXCEEDED`；
- 不能确认额度时 fail closed，返回 `QUOTA_CHECK_FAILED`，不冒险消耗；
- 上游请求开始后立刻使短 TTL 额度值失效，下一次请求重新查询；
- 不自动重试。

完整回答：

- 只缓存成功且有最终内容的回答，TTL 30 分钟，容量 80；
- 键为规范化 query + model；
- 缓存重放发送同样的 `meta / reasoning / delta / done` 事件；
- `meta.status=cache_hit` 且 `done.cached=true`，界面明确显示“缓存结果，未再次请求上游”，不伪装首次生成。

防重复：

- 相同 query + model 已在生成时，第二个请求立即返回 `409 GENERATION_IN_PROGRESS`；
- 不加入第一个请求的流，也不额外调用上游；
- 生成失败、取消或流错误不会写入完整回答缓存，并会释放当前进程的 in-flight 标记。

边界：

- 缓存、in-flight 和 active generation 都是当前 Node 服务进程内状态；
- 跨 Serverless 实例不保证共享缓存或并发锁。本轮没有引入数据库锁或其他持久缓存，因为任务禁止数据库变更。

服务端超时：

- 额度查询：10 秒；
- 建立直答连接：20 秒；
- 流空闲：30 秒；
- 总流时长：120 秒；
- Route `maxDuration=120`；
- 测试环境通过服务端环境变量缩短空闲超时，以验证真实浏览器超时状态。

## 7. 错误状态

以下错误分别可见，且均不自动重试：

- `AUTH_REQUIRED` / `AUTH_INVALID`
- `QUOTA_EXCEEDED`
- `QUOTA_CHECK_FAILED`
- `RATE_LIMIT`
- `NETWORK_ERROR`
- `TIMEOUT`
- `UPSTREAM_INVALID_REQUEST`
- `UPSTREAM_ERROR`
- `STREAM_ERROR`
- `STREAM_INCOMPLETE`
- `EMPTY_RESPONSE`
- `GENERATION_IN_PROGRESS`
- 用户取消

已有部分内容时，错误区明确说明片段不完整；不会把失败、取消或流中断显示成“空回答”。

## 8. 测试结果

### mock 纯函数与服务流

`node --experimental-strip-types scripts/verify-phase-four-zhida.cjs` 通过，覆盖：

- 三个模型；
- 默认 `zhida-agent`；
- 上游请求体只有 `model/messages/stream`；
- Bearer 与秒级时间戳存在，但 Secret 不出现在 SSE 响应；
- 多个 delta；
- 心跳；
- reasoning；
- 任意 SSE 分块；
- 流中错误；
- 有 `finish_reason` 但没有 `[DONE]`；
- 无结束原因且无 `[DONE]`；
- 超时；
- 取消；
- 缓存重放；
- 额度为 0 时上游调用为 0；
- 鉴权；
- 限流；
- 同键并发只产生一次上游调用。

### mock 上游与真实 Route Handler 浏览器

`node scripts/verify-phase-four-browser.cjs` 通过，使用现有：

```text
query=机器学习
questionId=00040f81-cab7-4366-b2cc-ce68120c7f5e
```

验证：

- 不在输入、搜索加载或页面打开时自动调用直答；
- 主动点击前本站直答请求和 mock 上游调用均为 0；
- 真实生产构建的本站 Route Handler 逐块转发 mock 上游 SSE；
- 首字到完成约 890 ms，不是缓冲完整回答；
- reasoning、多次 delta、完成和缓存状态可见；
- 长文滚动区域完整显示，无横向溢出；
- 取消会中止上游流并显示取消状态；
- 模式切换清空旧内容，旧流不写入新模式；
- 流错误、无结束标记、超时、限流、鉴权、额度为 0、网络和非法参数均显示独立状态；
- 并发重复请求返回 `GENERATION_IN_PROGRESS`；
- 同 query + model 重放命中缓存，上游调用不增加；
- AI 区域没有引用链接；
- 1440×900 和 390×844 无页面/AI 面板/答案横向溢出；
- 运行时异常和控制台错误为 0。

截图：

- `shots/phase-four-zhida-1440.png`
- `shots/phase-four-zhida-390.png`

### 真实单次联调

测试前免费额度：

```json
{
  "APIID": "zhida_openai",
  "TotalQuota": 100,
  "TotalUsed": 0,
  "RemainingQuota": 100
}
```

严格只发送 1 次：

```text
POST /api/zhihu/zhida
query=机器学习
model=zhida-agent
stream=true
```

结果：

```json
{
  "httpStatus": 502,
  "contentType": "application/json",
  "error": {
    "code": "NETWORK_ERROR",
    "message": "无法连接知乎直答服务，请检查网络后主动重试。",
    "requestId": "571b8ca3-4fde-4d86-9d49-aec05c671d65",
    "quotaRemaining": 100,
    "retryable": false
  }
}
```

本次实施阶段首次联调没有真实 SSE 到达，没有重试，也没有用 mock 冒充真实成功。该次 502 的 Request ID 继续保留，不被后续成功覆盖。

测试后免费额度：

```json
{
  "APIID": "zhida_openai",
  "TotalQuota": 100,
  "TotalUsed": 0,
  "RemainingQuota": 100
}
```

因此：

- 正式端点、Bearer 鉴权、默认 `zhida-agent` 和 `stream=true` 的代码已经接入；
- mock 上游证明本站代理是真流式；
- 实施阶段首次正式请求发生过 HTTP 502；后续独立审核另行完成了一次真实成功 SSE；
- 本次首次网络失败前后免费额度接口均观察为 `TotalUsed=0 / RemainingQuota=100`，这只能说明当时计数器未变化，不推断计费结论。

### 后续独立审核的真实成功 SSE

独立第四阶段审核后来完成了一次真实成功联调，证据如下：

- 正式 URL：`https://developer.zhihu.com/v1/chat/completions`
- 模型：`zhida-agent`
- 流式参数：`stream=true`
- HTTP 状态：200
- Content-Type：`text/event-stream`
- 共收到 38 个事件，类型包含 `meta`、`reasoning`、`delta`、`done`
- 首字耗时：30,651 ms
- 完成耗时：60,409 ms
- 首字到完成相隔：29,758 ms
- 最终回答：2,297 字
- 调用前后免费额度接口均观察为 `TotalUsed=0 / RemainingQuota=100`

上述真实成功证明正式端点和真流式协议能够跑通。额度接口在调用前后保持相同计数器，只记录观察值，不据此推断是否计费或免费额度如何结算。

第五阶段随后只进行页面整合、网络拦截和隔离 mock 上游验证，没有新增真实直答业务调用；第五阶段 mock 成功不能替代本段独立审核的真实成功证据，两者的来源和用途分开记录。

### 回归与构建

已通过：

```text
npm run lint
npx tsc --noEmit
npm run build
node --experimental-strip-types scripts/verify-phase-one-mock.cjs
node --experimental-strip-types scripts/verify-phase-two-search.cjs
node --experimental-strip-types scripts/verify-phase-three-search.cjs
node scripts/verify-phase-one-browser.cjs
node scripts/verify-phase-two-browser.cjs
node scripts/verify-phase-three-browser.cjs
node --experimental-strip-types scripts/verify-phase-four-zhida.cjs
node scripts/verify-phase-four-browser.cjs
```

前三阶段浏览器回归分别在当前生产构建上重新通过：

- 第一阶段：字段、问题推荐、回答摘要、分页、额度错误、响应式；
- 第二阶段：77 条输入去重为 76、800 组合、四种排序、缺失值和覆盖度；
- 第三阶段：30 条自然问法、双重门控、受控扩展、四主分类、组合筛选、旧流/旧状态无回退。

构建中有一个既有 `middleware` 约定弃用警告和 Edge Runtime 弃用提示；不是本阶段新增错误，生产构建成功。

## 9. 安全、数据库与视觉影响

安全：

- Access Secret 仅由服务端 `process.env.ZHIHU_ACCESS_SECRET` 读取；
- 不接受浏览器传入上游 messages、额外模型字段或其他请求字段；
- SSE 和 JSON 错误都不返回 Secret；
- 服务端与测试脚本不打印 Secret；
- 不自动重试有副作用请求；
- edge guard 为 `/api/zhihu/zhida` 仅 POST 增加 6 次/5 分钟限流，原有搜索与问题发现规则不变。

数据库：

- 没有新增或执行迁移；
- 没有写入 AI 回答；
- AI 回答不保存为 `sources` 或 `snapshots`；
- 测试后只读计数仍为：

```text
questions=88
sources=30
snapshots=6
follows=1
garden_explorations=3
```

视觉：

- 保留深空蓝、香槟金和原有搜索页结构；
- 新增独立蓝金 AI 面板，位于真实来源与相关问题之后；
- 不使用普通聊天输入框；
- 三模式在桌面紧凑横排，手机改为单列；
- 长文内部滚动，外层页面保持完整可读；
- 1440×900 和 390×844 均无横向溢出。

## 10. 未解决与边界

- 第四阶段实施阶段首次正式联调返回 HTTP 502（Request ID `571b8ca3-4fde-4d86-9d49-aec05c671d65`）；后续独立第四阶段审核另行完成一次真实成功 SSE。两个事实同时保留，不能以成功覆盖首次失败，也不能以首次失败否认后续成功。
- 缓存和并发锁仍是单服务进程范围，跨 Serverless 实例不保证只生成一次。
- AI 回答按接口能力只提供自由文本；没有 guaranteed citations，因此页面不生成任何引用链接。
- AI 内容类型仍未参与普通知乎来源筛选，当前只在独立区域展示。
- 第三、第四阶段均已完成独立审核；本段只补录独立审核已确认的真实成功 SSE 事实，不改变实现结论。
- 第五阶段页面整合与五词总验收后续已在独立报告中记录；两个阶段均未部署，第五阶段未新增真实直答调用。
