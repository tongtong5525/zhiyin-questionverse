import { EmbeddedTreaFrame } from "./embedded-trea-frame";
import "./following-trea-stage.css";

export function FollowingTreaStage() {
  return (
    <main className="following-trea-stage">
      <EmbeddedTreaFrame
        className="following-trea-frame"
        src="/trea/following-runtime/index.html"
        title="我的关注信号 · 知因"
        loading="eager"
      />
    </main>
  );
}
