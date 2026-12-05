import { EmbeddedTreaFrame } from "./embedded-trea-frame";
import "./profile-trea-stage.css";

export function ProfileTreaStage() {
  return (
    <main className="profile-trea-stage">
      <EmbeddedTreaFrame
        className="profile-trea-frame"
        src="/trea/profile-runtime/index.html"
        title="我的观测站 · 知因"
        loading="eager"
      />
    </main>
  );
}
