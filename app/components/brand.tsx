import Image from "next/image";
import Link from "next/link";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="brand" href="/" aria-label="知因·问题探索博物馆首页">
      <span className="brand-mark" aria-hidden="true">
        <Image
          src="/brand/zhiyin-orb-mark.png"
          alt=""
          width={80}
          height={80}
          sizes="48px"
          priority
          draggable={false}
        />
      </span>
      <span className="brand-copy">
        <strong>知因</strong>
        {!compact && <span>问题探索树</span>}
      </span>
    </Link>
  );
}
