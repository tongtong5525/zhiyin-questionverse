# 知乎搜索系统第一阶段完成报告

日期：2026-11-24 至 2026-11-25  
状态：第一阶段已通过独立审核。仍为本机验收、未部署；审核期间的真实调用次数、当日额度与既有问题解析副作用继续如实保留在本报告中。

## 1. 本阶段范围

只完成原始任务中的“第一阶段：完善知乎内容检索”：

- 保留知乎搜索原始字段并区分知因派生展示字段；
- 接入真实 `question_recommendations`；
- 接入真实 `question_answers` 服务端回答摘要；
- 增加问题发现额度控制、缓存、in-flight 合并、分页和错误状态；
- 在搜索页加入按需加载的相关问题入口与回答摘要展开；
- 保持来源、搜索、关注、快照、主题页、Trea 和六阶段页面结构。

没有实现排序算法、筛选栏、专业词扩展、知乎直答 Agent、流式解读或最终页面总整合。

## 2. 修改文件

新增：

- `lib/zhihu-discovery-types.ts`
- `lib/zhihu-discovery.ts`
- `lib/zhihu-discovery-contract.ts`
- `lib/zhihu-discovery-http.ts`
- `lib/zhihu-search-contract.ts`
- `lib/ttl-inflight-cache.ts`
- `lib/snapshot-source-mapping.ts`
- `app/api/zhihu/question-discovery/recommendations/route.ts`
- `app/api/zhihu/question-discovery/answers/route.ts`
- `app/api/zhihu/question-discovery/quota/route.ts`
- `app/components/live-zhihu-discovery.tsx`
- `scripts/verify-phase-one-mock.cjs`
- `scripts/verify-phase-one-browser.cjs`
- `shots/phase-one-discovery-1440.png`
- `shots/phase-one-discovery-390.png`

修改：

- `lib/live-search-types.ts`
- `lib/zhihu-cli.ts`
- `lib/snapshot-service.ts`
- `lib/time-machine-timeline.ts`
- `app/components/live-search-experience.tsx`
- `app/globals.css`
- `netlify/edge-functions/api-guard.ts`
- `PROJECT_CONTEXT.md`

## 3. 搜索字段映射

知乎原始项现在保存在 `LiveSourceItem.raw`，字段名保持知乎协议大小写：

| 知乎原始字段 | 用途 |
| --- | --- |
| `Title` | 原始标题，保留知乎后缀 |
| `Headline` | 原始导语；`ContentText` 缺失时才用于派生摘要 |
| `ContentType` | 原始类型，如 `Answer` |
| `ContentID` | 原始内容 ID |
| `ContentText` | 原始搜索摘要 |
| `Url` | 原始链接，保留跟踪参数 |
| `VoteUpCount` | 原始赞同数 |
| `CommentCount` | 原始评论数 |
| `AuthorName` | 原始作者名 |
| `AuthorSignature` | 原始作者签名 |
| `AuthorAvatar` | 原始头像地址 |
| `AuthorBadge` | 原始认证图标 |
| `AuthorBadgeText` | 原始认证文案 |
| `EditTime` | 原始编辑时间 |
| `CreateTime` | 原始创建时间 |
| `AuthorityLevel` | 原始权威等级 |
| `RankingScore` | 原始排序分，不覆盖、不改写 |
| `CommentInfoList` | 原始精选评论 |

知因派生字段包括 `title`、`author`、`contentType`、`excerpt`、`url`、`publishedAt`、`voteUpCount`、`commentCount`、`authorityLevel`、`rankingScore` 等。派生字段只服务展示和时间轴，不替代 `raw`。

缺失值的处理：

- 缺失或空白的原始文本字段为 `null`；
- 缺失的赞同数、评论数、权威等级和排序分为 `null`；
- 页面显示“赞同数未知”“评论数未知”“时间未知”等明确未知文案；
- 真实 `0` 赞同或评论保持为 `0`；
- `publishedAt` 同时返回 `timeBasis`，标明日期来自 `CreateTime` 还是 `EditTime`；
- 无 `ContentText` 而使用 `Headline` 时返回 `excerptBasis: "Headline"`。

## 4. 来源和快照持久化

没有修改生产数据库结构。

搜索来源 upsert 继续沿用现有 `sources` 唯一键 `(question_id, url)` 和快照幂等逻辑，并新增：

- `sources.raw_payload` 写入完整原始项；
- 当计数未知时，不向 upsert 对象写入对应计数键，避免把已有已知计数覆盖成 0；
- 现有 `title`、`author`、`summary`、`source_type`、`published_at` 和关联合照常维护。

`raw_payload` 的实际写库路径目前只通过纯映射 mock 验证，本次没有执行生产写入验证；现有 30 条 `sources` 的 `raw_payload` 仍为空。

审核早期访问 `/explore?q=机器学习` 时未带 `questionId`，触发现有 `resolve/create` 行为，自动创建问题记录 `00040f81-cab7-4366-b2cc-ce68120c7f5e`（`title=机器学习`，`slug=live-e0ab0981aba5c06d`）。这是审核流程产生的现有问题解析副作用，不是 `question_recommendations` 或 `question_answers` 接口写入。记录按要求保留，不得删除，待用户决定是否清理。

## 5. 真实知乎问题发现接口

新增服务端 API：

- `GET /api/zhihu/question-discovery/recommendations?q=...&count=5`
- `GET /api/zhihu/question-discovery/answers?questionUrl=...&offset=0&limit=10`
- `GET /api/zhihu/question-discovery/quota`

行为：

- `question_recommendations` 使用 `Query + Count`，Count 协议范围 1–20，页面固定最多请求 5；
- 只保留服务端返回且通过知乎问题链接校验的 `Title`、`Url`；
- `question_answers` 必须传完整知乎问题 URL、非负 `Offset` 和 1–50 的 `Limit`；
- 只读取 `Summary`、`ContentType`、`ContentToken`、`Url` 和 `Paging`；
- 前端明确标注“服务端回答摘要”，不称 AI 摘要或全文；
- `IsEnd=true` 显示末页；
- `IsEnd=false` 且存在 `NextOffset` 时，仅用户主动点击才加载下一页；
- `IsEnd=false` 但缺少 `NextOffset` 时停止并显示“分页信息不完整”；
- `Totals` 只按服务端原值展示，不用返回条数反推。

Access Secret 只在服务端 `process.env.ZHIHU_ACCESS_SECRET` 读取。浏览器只调用本站 Route Handler。

## 6. 缓存、额度和错误

问题发现缓存全部按需触发，不在搜索框输入、页面加载或检索成功时自动请求：

- 当前缓存是进程内 TTL 缓存与进程内 in-flight 合并，只能保证单个服务进程内的相同键去重；
- 跨 Serverless 实例不保证去重，不能视为分布式锁或跨实例共享缓存；

- 推荐缓存 TTL 30 分钟，容量 40；
- 回答摘要缓存 TTL 15 分钟，容量 80，键为规范化问题 URL + Offset + Limit；
- 额度缓存 TTL 15 秒，容量 4；
- 推荐、回答和额度查询均合并相同键的 in-flight 请求；
- 失败结果不缓存，也不自动重试；
- 页面对加载中按钮禁用，折叠后重新展开复用组件内已有结果；
- 相同参数重复请求真实接口时返回 `meta.cached=true`。

问题推荐与回答摘要共用 `question_discovery`：

- 上游返回 `30001` 时，只调用免费额度接口判断剩余额度；
- `RemainingQuota=0` 返回 `QUOTA_EXCEEDED`；
- 仍有余量返回 `RATE_LIMIT`；
- 额度查询失败时返回限流状态，并明确“剩余额度暂时无法确认”；
- 鉴权、超时、网络失败、上游异常、空结果、分页结束和分页不完整均有独立状态。

Netlify API guard 已增加三条新路由的站点级频率限制。

## 7. 真实最小联调

额度时间线如下。

2026-11-24 实施日的历史联调基线（免费额度查询）：

```json
{
  "APIID": "question_discovery",
  "TotalQuota": 100,
  "TotalUsed": 2,
  "RemainingQuota": 98
}
```

这组 `TotalUsed=2`、`RemainingQuota=98` 只记录 2026-11-24 实施日的历史联调基线，不是 2026-11-25 审核当天的起始额度。

2026-11-25 审核前，`question_discovery` 已按自然日重置为 `TotalUsed=0`、`RemainingQuota=100`。2026-11-25 当天第一阶段验收真实调用总共为：

- `question_recommendations`：1 次；
- `question_answers`：2 次。

第二次回答摘要来自审核首次真实浏览器展开推荐列表中的另一问题 URL（知乎问题 `266291909`），是审核操作主动触发，不是产品自动重试或自动翻页。

真实推荐返回 5 条：

1. [如何系统学习机器学习？](https://www.zhihu.com/question/266291909)
2. [机器学习可以自学吗？](https://www.zhihu.com/question/7859966761)
3. [自学机器学习的路线是什么呢？](https://www.zhihu.com/question/1928284479711056225)
4. [如何才能做到对机器学习知其然知其所以然？](https://www.zhihu.com/question/8601210295)
5. [许多量化团队用机器学习 7×24 筛选因子，标准多依赖统计指标，黑箱式的统计套利是不是一场危险的游戏？](https://www.zhihu.com/question/1933946436787074339)

这些条目的知乎原始 URL 已写入阶段测试输出，没有生成问题或链接。

真实回答摘要使用[如何系统学习机器学习？](https://www.zhihu.com/question/266291909)：

```json
{
  "items": [],
  "paging": {
    "IsEnd": false,
    "NextOffset": 5,
    "Totals": null,
    "IsComplete": true
  }
}
```

该回答摘要页没有通过服务端过滤的可展示摘要，但不是失败或末页；应按服务端 `NextOffset=5` 继续。文档没有把这一页写成“没有回答”，也不能把审核主动触发的两次摘要调用写成产品自动请求。

相同参数再次请求时：

- 推荐：`meta.cached=true`；
- 回答摘要：`meta.cached=true`，分页信息保持不变。

2026-11-25 当天最终免费额度为：

```json
{
  "TotalQuota": 100,
  "TotalUsed": 3,
  "RemainingQuota": 97
}
```

三次真实业务调用对应一次问题推荐和两次回答摘要。相同参数重复请求命中缓存，没有自动额外扣额。

搜索“机器学习”还验证了真实原始字段：10 条结果均含 `Headline`、`CreateTime`、`RankingScore`；真实缺失的 `AuthorSignature` 为 `null`，真实 `0` 赞同/评论保持 `0`。

## 8. 测试证据

已通过：

- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`
- `node --experimental-strip-types scripts/verify-phase-one-mock.cjs`
- `node scripts/verify-phase-one-browser.cjs`
- 1440×900 与 390×844 生产构建浏览器检查
- 搜索、首页、热搜、主题、关注、个人、庭院、六个阶段页面与 `/api/trea-journey` 只读 200 冒烟

mock 覆盖：

- 18 个原始/辅助字段保真；
- 缺失值 `null` 和展示层“未知”；
- `raw_payload` 映射且缺失计数不写入 upsert；
- 推荐和回答链接校验；
- 服务端回答摘要字段；
- `IsEnd`、`NextOffset` 和分页不完整；
- TTL、容量淘汰、in-flight 合并、失败不缓存；
- 额度/限流/鉴权/超时/网络错误分类。

浏览器检查覆盖：

- 检索成功后没有自动调用问题发现 API；
- 相关问题按用户点击加载；
- 真实 `Title/Url` 链接展示；
- 回答摘要明确标注服务端来源；
- `NextOffset` 主动翻页与末页状态；
- 额度不足、超时、分页不完整和空页状态；
- 折叠/重新展开不重复请求；
- 1440×900 与 390×844 无横向溢出。

浏览器测试对问题发现响应使用 mock；搜索内容和问题身份使用真实本地服务和既有数据库记录。真实 API 推荐/回答结果由上述单独联调验证。

## 9. 数据库与生产数据

- 没有新增或执行迁移；
- 当前只读计数为 `questions=88, sources=30, snapshots=6, follows=1, garden_explorations=3`；
- 审核访问 `/explore?q=机器学习` 未带 `questionId` 时，触发现有 resolve/create 行为，创建 `00040f81-cab7-4366-b2cc-ce68120c7f5e`（title 为 `机器学习`，slug 为 `live-e0ab0981aba5c06d`）；
- 这条问题记录是审核流程副作用，不是问题发现或回答摘要接口写入；按要求保留，不删除，待用户决定是否清理；
- 现有 30 条 `sources` 的 `raw_payload` 仍为空；
- `raw_payload` 实际写库路径只经过 mock 验证，本次未做生产写入验证。

## 10. 视觉影响

搜索页原有主结构和深空视觉保持不变。新增区域位于来源列表之后、观点速览交接之前：

- 默认只显示“相关知乎问题”说明和按需按钮；
- 展开后为紧凑列表，不引入筛选栏或大面积卡片；
- 回答摘要使用左侧金色细线区分，并明确标注来源；
- 桌面信息密度克制，手机改为单列且问题标题、原链接和摘要入口完整可见；
- 没有修改六阶段、Trea、关注、个人或庭院视觉。

## 11. 未完成与边界

以下未在本阶段实现：

- 搜索排序（综合推荐、点赞、最新、相关度）；
- 内容类型、领域、知识深度筛选；
- 专业词扩展、意图识别和知识关联；
- 知乎直答 Agent、模型切换和流式输出；
- 最终搜索页面总整合；

第二阶段排序与筛选、第三阶段专业词扩展、第四阶段知乎直答 Agent、第五阶段最终页面总整合均未在本报告中实现。第一阶段已通过独立审核，但仍为本机验收、未部署；第二阶段当时尚未开始。
