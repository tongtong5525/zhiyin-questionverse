export function QuestionIdentityError({
  code,
  message,
  embedded = false,
}: {
  code: string;
  message: string;
  embedded?: boolean;
}) {
  const content = (
    <section className="live-search-error" role="alert">
      <div className="error-code">{code}</div>
      <div>
        <span className="section-kicker">QUESTION IDENTITY COULD NOT VERIFY</span>
        <h2>问题身份校验未通过</h2>
        <p>{message}</p>
        <small>
          页面不会静默切换到另一条问题记录。请从搜索结果或任意门重新进入。
        </small>
      </div>
    </section>
  );

  if (embedded) return content;
  return (
    <main className="live-search-page">
      <section className="page-shell wrap live-search-body">
        {content}
      </section>
    </main>
  );
}
