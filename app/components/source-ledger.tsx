import { question, sources } from "@/lib/question-data";

export function SourceLedger() {
  return (
    <section className="source-ledger" aria-labelledby="source-ledger-title">
      <div className="source-ledger-head">
        <div>
          <span className="section-kicker">SOURCE LEDGER</span>
          <h2 id="source-ledger-title">这次讨论，究竟站在哪些原回答上</h2>
        </div>
        <div className="source-ledger-method">
          <span>检索方式</span>
          <strong>知乎开放平台 · 知乎搜索</strong>
          <span>检索时间 · {question.lastVerified}</span>
        </div>
      </div>

      <div className="source-ledger-list">
        {sources.map((source, index) => (
          <a
            className="source-record"
            href={source.url}
            target="_blank"
            rel="noreferrer"
            key={source.id}
          >
            <span className="source-record-index">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="source-record-main">
              <div className="source-record-meta">
                <span>{source.author}</span>
                {source.authorBadge && <span>{source.authorBadge}</span>}
                <time>{source.publishedAt}</time>
              </div>
              <h3>{source.title}</h3>
              <p>{source.excerpt}</p>
            </div>
            <div className="source-record-side">
              <span>{source.voteUpCount} 赞同</span>
              <strong>
                阅读回答
                <svg viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M6 3h7v7M13 3 5 11M11.5 9.5V13h-9V4h3.5" />
                </svg>
              </strong>
            </div>
          </a>
        ))}
      </div>

      <div className="source-ledger-note">
        <span>阅读提示</span>
        <p>
          赞同数是检索时单条回答的指标，不代表全站意见分布。展签中的观点是策展归纳；原回答可能更长，也可能包含未进入摘要的论证与反例。
        </p>
      </div>
    </section>
  );
}
