# 知乎搜索系统第五阶段报告：搜索结果整合与总验收

日期：2026-11-25  
状态：第五阶段已通过最终独立审核，搜索系统五阶段升级在本机完成；尚未部署，交付前仍需排除本地明文环境副本并复核部署配置。未发现搜索/页面核心缺陷，前四阶段功能未回退。

## 1. 本阶段范围

完成原始任务“六、第五阶段：搜索结果页面体验优化”和“八、测试与验收”的整体收口：

- 真实知乎来源、知识延伸、实际应用/案例、相关问题/回答摘要、AI 知识解读保持为独立区域；
- 启用内容类型中的“AI 知识解读”，作为独立区域定位和状态筛选；
- 完整展示真实来源字段，未知与真实 0 分开；
- 区分初始化、加载、空结果、失败、筛选空、扩展失败和完整 AI 状态；
- 串行真实验收五个词、问题推荐与回答摘要；
- 回归首页、搜索、主题、关注、个人、庭院、时间线、六阶段、Trea 和 `/api/trea-journey`；
- 修复总验收发现的状态语义、知乎候选相关性和关注页手机横向溢出问题。

没有重新设计网站，没有删除既有搜索交互，没有修改数据库结构或执行迁移。

## 2. 搜索页最终结构

页面仍保留原深空蓝、香槟金、暖白视觉和搜索页结构，信息顺序为：

1. 搜索框、真实检索状态和搜索范围；
2. 知因专业词理解、受控扩展、探索意图和四主分类；
3. 知乎真实来源卡，按直接匹配、知识延伸、实际应用、案例探索分组；
4. 相关知乎问题与服务端回答摘要；
5. 独立 AI 知识解读区域；
6. 进入观点速览的交接入口。

真实来源卡完整展示：

- 标题、摘要；
- 作者、内容类型；
- 发布时间及 `CreateTime/EditTime` 依据；
- 点赞量、评论量；
- 领域和置信度、知识深度和置信度、主分类和置信依据；
- 原始 `RankingScore`、权威等级、综合依据覆盖；
- 原始知乎链接。

字段缺失显示“作者未知”“摘要未知”“时间未知”“赞同数未知”“评论数未知”等；真实 `0` 保持 `0`，没有用 0 代替未知。

相关问题、回答摘要和 AI 内容不会进入真实来源数量、筛选、快照或原链接卡。

## 3. AI 知识解读独立筛选

内容类型中的“AI 知识解读（独立区域 / 不计入来源）”现已启用。

选择后：

- 页面滚动并聚焦独立的 `#live-zhida-interpretation`；
- 不切换、不隐藏、不改写知乎真实来源；
- 来源数量仍按知乎结果计算；
- AI 状态单独显示为尚未生成、生成中、等待首字、首字已显示、已生成、缓存已重放、生成失败或已取消；
- 失败状态明确写“AI 生成失败不等同于知乎来源为空”；
- 来源列表、筛选数量、相关问题和快照中都没有 AI 卡片或伪造 AI 原链接。

AI 区域仍由用户主动点击后调用，默认模型 `zhida-agent`。区域固定标注：

- 知乎直答生成内容；
- 内容类型筛选 · 独立区域；
- 非知乎原文；
- AI 生成内容尚未提供结构化可核验引用，需要结合真实知乎原文核验。

## 4. 页面状态收口

### 空结果与失败分离

`EMPTY_RESULTS` 不再套用“SEARCH COULD NOT FINISH”失败容器，改为独立空结果视图：

- 标题：这次没有找到可展示的内容；
- 明示 `EMPTY_RESULTS`；
- 明确“不是网络失败、限流或额度耗尽”；
- 保留 Request ID（存在时）；
- 提供“修改问题”和“用当前问题重新检索”。

网络、鉴权、限流、额度、超时和上游错误继续使用失败视图。

### 已覆盖状态

| 状态 | 验证方式 | 结果 |
| --- | --- | --- |
| 初始搜索页 | `/explore` 无问题参数 | 正常初始视图，不创建问题 |
| 加载 | 延迟浏览器搜索请求 | 显示真实检索加载状态 |
| 检索成功 | 五词真实缓存页面 | 19–20 条来源完整展示 |
| 无结果 | 浏览器网络拦截 `EMPTY_RESULTS` | 独立空视图，不混同失败 |
| 搜索失败 | 浏览器网络拦截 `TIMEOUT` | 独立失败视图和 Request ID |
| 筛选为空 | 真实缓存组合筛选 | 明确空筛选，可清除恢复 |
| 扩展失败 | mock `TIMEOUT` | 保留原查询 10 条并显示失败 |
| 扩展为空 | mock empty | 保留原查询 10 条并显示为空 |
| AI 未生成 | AI 内容类型筛选 | 明确待生成，未自动调用 |
| AI 生成中 | mock 上游慢流 | 显示连接/预检状态 |
| AI 首字 | 增量 SSE | 首字出现后显示“首字已显示” |
| AI 完成 | 多 delta + done | 完整保留长文 |
| AI 取消 | 用户取消 | 保留片段并标为不完整 |
| AI 缓存重放 | 同 query + model 再次展示 | 明确缓存，未增加上游调用 |
| AI 额度不足 | 免费额度返回 0 | 不发送上游业务请求 |
| AI 限流 | mock 429 | 显示 `RATE_LIMIT` |
| AI 超时 | mock 无数据流 | 显示 `TIMEOUT`，不自动重试 |
| AI 失败 | 流中 error / 无完成标记 | 分别显示 `STREAM_ERROR`、`STREAM_INCOMPLETE` |

## 5. 知乎问题推荐相关性

真实 `question_recommendations` 接口只返回标题和 URL，不提供逐条相关度。真实验收发现“关联规则”返回的 5 条均为“平台规则、物理规则、家庭规则”等泛义词。

新增 `lib/discovery-relevance.ts`：

- 仅对命中当前专业词、别名或受控知识关系的标题保留“相关知乎问题”身份；
- 普通非专业词不做该层过滤；
- 显示知乎原始候选数与过滤数；
- 候选全部未命中时明确写“知乎候选未命中当前专业关系”，不补造问题；
- 过滤只作用于问题推荐展示，不改变来源、快照或额度逻辑。

五词真实候选过滤结果：

| 验收词 | 知乎原始候选 | 命中专业关系 | 被过滤 |
| --- | ---: | ---: | ---: |
| 人工智能 | 5 | 5 | 0 |
| 机器学习 | 5 | 5 | 0 |
| 关联规则 | 5 | 0 | 5 |
| 神经网络 | 5 | 5 | 0 |
| 教育技术 | 5 | 0 | 5 |

回答摘要仍按用户主动展开，不因问题推荐过滤而自动调用。

## 6. 五词真实检索结果

五个词均串行执行 `expand=1`，每个专业词最多原查询 + 一次扩展检索；未主动刷新。

| 查询 | 合并来源 | 唯一 URL | 缓存 | 直接匹配 | 知识延伸 | 实际应用 | 案例探索 |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| 人工智能 | 20 | 20 | 否 | 10 | 9 | 1 | 0 |
| 机器学习 | 20 | 20 | 是 | 10 | 9 | 0 | 1 |
| 关联规则 | 19 | 19 | 否 | 10 | 5 | 3 | 1 |
| 神经网络 | 20 | 20 | 否 | 10 | 10 | 0 | 0 |
| 教育技术 | 20 | 20 | 否 | 10 | 7 | 2 | 1 |

说明：

- 机器学习复用既有原查询和扩展缓存；
- 其余四词执行 8 次真实知乎检索，对应四个原查询 + 四次的唯一扩展查询；
- 实际应用和案例为空时保留真实 0，没有补位；
- 所有结果均保留原始知乎链接；
- 真实数据中 0 赞同、0 评论继续显示 0。

页面浏览器验收中，五词均通过：

- 四种排序；
- 内容类型、领域、知识深度和四主分类组合筛选；
- 来源卡自身无横向溢出；
- 标题、摘要、作者、类型、时间、赞同、评论、领域、深度、主分类和原文链接均存在；
- 当前页面来源 URL 无重复。

## 7. 真实问题推荐与回答摘要

五词各请求一次真实 `question_recommendations`，并各请求一次真实 `question_answers` 首屏：

| 查询 | 推荐 HTTP | 推荐条数 | 回答摘要 HTTP | 摘要条数 | 分页 |
| --- | ---: | ---: | ---: | ---: | --- |
| 人工智能 | 200 | 5 | 200 | 10 | `IsEnd=false, NextOffset=10` |
| 机器学习 | 200 | 5 | 200 | 10 | `IsEnd=false, NextOffset=10` |
| 关联规则 | 200 | 5 | 200 | 10 | `IsEnd=false, NextOffset=10` |
| 神经网络 | 200 | 5 | 200 | 10 | `IsEnd=false, NextOffset=10` |
| 教育技术 | 200 | 5 | 200 | 10 | `IsEnd=false, NextOffset=10` |

没有再请求第二页，没有自动翻页。回答摘要保持“服务端回答摘要”标记，不冒充全文或 AI 摘要。

## 8. 额度与真实调用

真实调用前免费额度：

| API | TotalUsed | TotalQuota | RemainingQuota |
| --- | ---: | ---: | ---: |
| `zhihu_search` | 1 | 5000 | 4999 |
| `question_discovery` | 3 | 100 | 97 |
| `zhida_openai` | 1 | 100 | 99 |

业务请求完成后的即时额度快照仍显示旧值 `1/3/1`；后续免费额度计数器更新后复核为：

| API | TotalUsed | TotalQuota | RemainingQuota | 本次新增 |
| --- | ---: | ---: | ---: | ---: |
| `zhihu_search` | 9 | 5000 | 4991 | 8 |
| `question_discovery` | 13 | 100 | 87 | 10 |
| `zhida_openai` | 1 | 100 | 99 | 0 |

本阶段真实调用为：

- 知乎搜索：8 次；
- 问题推荐：5 次；
- 回答摘要：5 次；
- 真实直答：0 次。

同一搜索结果在后续页面浏览器测试中复用缓存。问题推荐和回答摘要没有自动重试、批量并发或新增第二页。

`shots/phase-five-live-evidence.json` 保留探针完成时即时观察到的 `1/3/1` 快照，并增加 `quotaCounterEvidence.counterUpdateLag=true`、`recheckedAt=2026-11-25T10:32:25.268Z` 和复核值，未把当时快照改写为 `9/13/1`。因此本报告统一采用：实际请求新增 8 次搜索、5 次推荐 + 5 次摘要、0 次真实直答；额度计数器后来复核为 `9/13/1`。

## 9. AI / zhida-agent 与流式边界

- 服务端已接入 `zhida-agent`，第五阶段未回退模型选择、额度预检、缓存、并发防重复或 SSE 解析。
- 第四阶段实施首次正式请求返回 HTTP 502（Request ID `571b8ca3-4fde-4d86-9d49-aec05c671d65`）；后续独立第四阶段审核另行完成了一次真实成功 SSE：正式端点 HTTP 200、`text/event-stream`、38 个 `meta/reasoning/delta/done` 事件，首字 30,651 ms、完成 60,409 ms、相差 29,758 ms，最终回答 2,297 字。调用前后免费额度接口均观察为 `TotalUsed=0 / RemainingQuota=100`，只记录计数器，不推断计费。
- 第五阶段没有新增真实直答业务调用；本阶段的 AI 整合使用隔离 mock 上游验证真实 Next.js Route Handler。第五阶段 mock 成功与第四阶段独立审核的真实成功证据分别记录，不混为一次测试。
- 浏览器中首字到完成约 899 毫秒，1465 字回答分段到达，不是完整缓冲后一次显示。
- 测试覆盖 reasoning、多个 delta、心跳、完成标记、缓存重放、取消、流错误、无完成标记、超时、限流、鉴权和额度不足。
- 第五阶段不新增真实直答调用；“真实成功 SSE”证据属于第四阶段后续独立审核，不写成第五阶段新增。

## 10. 全站回归

最终生产构建在 1440×900 和 390×844 下回归：

- 首页；
- 搜索初始态；
- 搜索真实结果；
- 主题世界；
- 关注；
- 个人；
- 庭院；
- 时间线；
- 观点速览、时光机、时代回声、成因探索、观点碰撞、重新认识；
- Trea 时代回声运行体；
- `/api/trea-journey`。

结果：

- 所有页面和 iframe 横向溢出均为 0；
- 运行时异常为 0；
- 控制台错误为 0；
- `/api/trea-journey` 返回 200，当前机器学习载荷含 10 个来源 ID。

## 11. 关注页手机布局修复

总验收首次发现 `/following` 在 390px 下内部 iframe 仍溢出 530px。

修复方式：

- 桌面和 700px 以上继续保留原 35/65 关注阵列与全息投影构图；
- 700px 以下改为同构纵向布局：信号阵列在上，全息投影在下；
- 保留搜索、排序、筛选、信标、Canvas、光束和投影交互；
- 缩窄导航、工具条和详情网格，避免横向滚动。

修复后 `/following` 外层与 iframe 在 390×844 下溢出均为 0。

## 12. 全组合测试

第五阶段纯函数测试新增 56 条夹具，覆盖：

- 知乎回答、文章、问题、未知类型；
- 六个正式领域与未分类；
- 三种深度与未分类；
- 四种排序；
- 四个知识主分类与全部分类。

共验证 3200 个来源筛选组合：

- 1500 个非空；
- 353 个不同结果集合；
- 全部精确交集；
- 输出无重复；
- AI 内容类型在来源结果集中始终为 0；
- AI 类型选项已启用且标注为独立区域。

## 13. 安全

- Access Secret 只在服务端读取；
- 浏览器只请求本站 Route Handler；
- 生产构建 `.next/static` 共扫描 36 个文件，知乎 Access Secret 与 Supabase service key 值匹配数均为 0；
- 测试脚本和输出没有打印或保存密钥值。
- `.env.local` 与 `.env.local.txt` 是本地工作区内的明文环境副本，内容含相同敏感键；两者均被 `.gitignore` 的 `.env*` 规则忽略，也不会由 Next.js 页面通道提供。
- 本地工作区风险：手工打包源码前必须排除 `.env.local`、`.env.local.txt` 及所有 `.env*` 文件，并考虑轮换已经出现在本地副本中的凭证。
- `.dockerignore` 已包含 `.env*`；本轮不需要修改该忽略规则。两个本地明文文件按要求保留，未删除、未移动、未读取或打印值。
- 重新请求 `/.env.local` 与 `/.env.local.txt` 均返回 404，不能作为产品下载通道。

## 14. 数据库变化

未新增或执行迁移，未修改表结构。

第五阶段通过 `/api/questions/resolve` 新增 4 条验收词问题：

| 查询 | questionId |
| --- | --- |
| 人工智能 | `88c2f741-56e6-4cb0-9b5d-4c5e201857f7` |
| 关联规则 | `3444fe24-c6e1-4067-9b14-b9a289192f83` |
| 神经网络 | `9d12a279-90b0-4ced-8649-317849e91b13` |
| 教育技术 | `2f40ced1-4c68-4235-beb1-af270f0f3f21` |

机器学习复用既有：

```text
00040f81-cab7-4366-b2cc-ce68120c7f5e
```

数据库只读计数：

| 表 | 测试前 | 测试后 | 变化 |
| --- | ---: | ---: | --- |
| `questions` | 88 | 92 | +4，来自安全问题解析 |
| `sources` | 30 | 30 | 0 |
| `snapshots` | 6 | 6 | 0 |
| `follows` | 1 | 1 | 0 |
| `garden_explorations` | 3 | 3 | 0 |

没有写入来源、快照、关注或庭院；没有删除任何既有问题或业务数据。

## 15. 修改与新增文件

修改：

- `lib/search-ranking.ts`
- `app/components/live-search-experience.tsx`
- `app/components/live-zhida-interpretation.tsx`
- `app/components/live-zhihu-discovery.tsx`
- `app/globals.css`
- `public/trea/following-runtime/index.html`
- `scripts/verify-phase-two-browser.cjs`
- `scripts/verify-phase-three-browser.cjs`
- `scripts/verify-phase-four-browser.cjs`
- `PROJECT_CONTEXT.md`
- `PHASE_FOUR_ZHIDA_STREAMING_REPORT.md`
- `PHASE_FIVE_SEARCH_EXPERIENCE_REPORT.md`
- `shots/phase-five-live-evidence.json`

新增：

- `lib/discovery-relevance.ts`
- `scripts/probe-phase-five-live.cjs`
- `scripts/verify-phase-five-search.cjs`
- `scripts/verify-phase-five-browser.cjs`
- `scripts/verify-phase-five-regression.cjs`
- `scripts/start-phase-five-test-server.cjs`
- `PHASE_FIVE_SEARCH_EXPERIENCE_REPORT.md`

截图与证据：

- `shots/phase-five-live-evidence.json`
- `shots/phase-five-search-1440.png`
- `shots/phase-five-ai-filter-1440.png`
- `shots/phase-five-ai-filter-390.png`
- `shots/phase-five-following-390.png`

本轮“有条件通过”修复只修改文档、证据 JSON 和既有测试辅助说明；`.dockerignore` 已包含 `.env*`，无需修改。

## 16. 自动测试结果

最终通过：

```text
npm run lint
npx tsc --noEmit
npm run build
node --experimental-strip-types scripts/verify-phase-one-mock.cjs
node --experimental-strip-types scripts/verify-phase-two-search.cjs
node --experimental-strip-types scripts/verify-phase-three-search.cjs
node --experimental-strip-types scripts/verify-phase-four-zhida.cjs
node --experimental-strip-types scripts/verify-phase-five-search.cjs
node scripts/verify-phase-one-browser.cjs
node scripts/verify-phase-two-browser.cjs
node scripts/verify-phase-three-browser.cjs
node scripts/verify-phase-four-browser.cjs
node scripts/verify-phase-five-browser.cjs
node scripts/verify-phase-five-regression.cjs
```

生产构建有一个既有 `middleware` 约定弃用警告和一个 Edge Runtime 弃用提示，构建成功，不是本阶段新增错误。

## 17. 未实现、限制与部署状态

- 知乎搜索仍是单次最多 10 条；综合排序和筛选只代表本轮搜索/一次扩展的内存结果，不是知乎全站排名。
- 浏览量、收藏量接口仍未提供，因此没有相关排序，也不推算热度。
- 问题推荐接口没有逐条相关度字段，当前使用保守的受控词/关系过滤；教育技术等词可能因此显示 0 条相关问题，而不用宽泛词强行补位。
- 问题发现与 AI 缓存仍是单服务进程内缓存；跨 Serverless 实例不保证共享或只生成一次。
- AI 内容仍是自由文本，没有结构化 citations，因此不生成引用链接。
- 第五阶段没有新增真实直答调用；真实成功 SSE 证据来自第四阶段后续独立审核。
- “领域”“知识深度”“探索意图”和四主分类仍是确定性规则，不等同于语义模型或向量检索。
- 本阶段已通过最终独立审核；剩余仅为交付前排除本地环境副本和部署复核，尚未部署到 Netlify。

## 18. 最终八项汇报

1. **实际完成功能**：五区搜索整合、AI 独立筛选与完整状态、空/失败分离、真实来源字段、专业关系候选过滤、四排序与 3200 组合筛选、五词串行验收、关注页手机布局。
2. **修改/新增文件**：见“15. 修改与新增文件”；本轮证据一致性修复只修改两份阶段报告、`PROJECT_CONTEXT.md` 和 `shots/phase-five-live-evidence.json`；`.dockerignore` 已满足要求，无需改动。
3. **数据库变化**：当前 `questions=92`，新增人工智能、关联规则、神经网络、教育技术 4 条验收问题；`sources=30`、`snapshots=6`、`follows=1`、`garden_explorations=3` 未变，未执行迁移，不删除新增问题。
4. **是否接入 zhida-agent**：已接入并保持默认；第四阶段后续独立审核完成过真实成功 SSE，第五阶段未新增真实直答请求。
5. **是否真正流式**：站点 Route Handler 使用 `ReadableStream` 真 SSE 转发；第五阶段隔离 mock 中首字到完成约 899 ms；第四阶段真实成功流首字到完成 29,758 ms。
6. **每日额度机制**：搜索使用 `zhihu_search`；推荐与回答摘要共用 `question_discovery`；直答使用 `zhida_openai`。按需触发、服务端预检、短 TTL 额度缓存、请求去重和完整回答缓存，不自动重试。第五阶段实际请求新增 8 搜索 + 5 推荐 + 5 摘要 + 0 直答，计数复核为 `9/13/1`。
7. **测试结果**：lint、tsc、生产构建、五词真实探针、3200 组合、前四阶段纯函数/浏览器、五词页面、AI 状态、全站桌面/手机回归通过；运行时与控制台错误为 0。
8. **未实现与原因**：浏览量/收藏量接口未提供；搜索单次最多 10 条；问题推荐无逐条相关度；分类为确定性规则；缓存和并发锁不跨 Serverless 实例；AI 无结构化 citations；尚未部署，交付前需排除本地环境副本并复核部署配置。
