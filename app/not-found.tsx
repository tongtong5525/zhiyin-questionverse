import Link from "next/link";

export default function NotFound() {
  return (
    <main className="not-found-page">
      <span>404 / EMPTY EXHIBITION</span>
      <h1>这个展厅还没有布展。</h1>
      <p>当前演示开放「AI 会取代教师吗？」这一条完整探索路线。</p>
      <Link className="button button-primary" href="/">
        进入首个展厅
      </Link>
    </main>
  );
}
