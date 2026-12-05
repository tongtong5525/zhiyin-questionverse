"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  type CSSProperties,
  useEffect,
  useRef,
  useState,
} from "react";
import { recordExploration } from "@/lib/exploration-client";
import { QuestionSearch } from "./question-search";

type MuseumDoor = {
  id: string;
  href: string;
  question: string;
  eyebrow: string;
  number: string;
  visual: string;
  tone: string;
  featured?: boolean;
};

const doors: MuseumDoor[] = [
  {
    id: "science-world",
    href: "/topic/science-world",
    question: "科技",
    eyebrow: "科技",
    number: "01",
    visual: "portal-tech",
    tone: "azure",
  },
  {
    id: "education-growth",
    href: "/topic/education-growth",
    question: "教育",
    eyebrow: "教育",
    number: "02",
    visual: "portal-education",
    tone: "champagne",
  },
  {
    id: "culture-entertainment",
    href: "/topic/culture-entertainment",
    question: "文化",
    eyebrow: "文化",
    number: "03",
    visual: "portal-culture",
    tone: "lilac",
  },
  {
    id: "hot",
    href: "/hot",
    question: "热搜榜",
    eyebrow: "热搜榜",
    number: "07",
    visual: "portal-trending",
    tone: "royal",
    featured: true,
  },
  {
    id: "society-relationship",
    href: "/topic/society-relationship",
    question: "社会",
    eyebrow: "社会",
    number: "04",
    visual: "portal-society",
    tone: "seafoam",
  },
  {
    id: "life-consumption",
    href: "/topic/life-consumption",
    question: "生活",
    eyebrow: "生活",
    number: "05",
    visual: "portal-life",
    tone: "sand",
  },
  {
    id: "tech-career",
    href: "/topic/tech-career",
    question: "艺术",
    eyebrow: "艺术",
    number: "06",
    visual: "portal-art",
    tone: "orchid",
  },
];

const randomGlyphs = ["✦", "◇", "⊕", "∘", "✧", "✺", "◌"];

function HallPortal({
  door,
  onOpen,
  disabled,
  spot,
}: {
  door: MuseumDoor;
  onOpen: (door: MuseumDoor, element: HTMLElement) => void;
  disabled: boolean;
  spot: boolean;
}) {
  const style = {
    "--portal-image": `url("/celestial/${door.visual}-matte.png")`,
    "--portal-delay": `${Number(door.number) * 55}ms`,
  } as CSSProperties;

  return (
    <Link
      className={`hall-portal hall-portal-${door.tone} ${
        door.featured ? "is-featured" : ""
      } ${spot ? "is-spot" : ""}`}
      style={style}
      href={door.href}
      data-door-id={door.id}
      aria-label={`${door.eyebrow}：${door.question}`}
      aria-disabled={disabled}
      onClick={(event) => {
        event.preventDefault();
        if (!disabled) {
          onOpen(door, event.currentTarget);
        }
      }}
    >
      <span className="hall-portal-glow" aria-hidden="true" />
      <span className="hall-portal-art" aria-hidden="true" />
      <span className="hall-portal-reflect" aria-hidden="true" />
    </Link>
  );
}

export function MuseumHome() {
  const router = useRouter();
  const pathname = usePathname();
  const timersRef = useRef<number[]>([]);
  const randomIntervalRef = useRef<number | null>(null);
  const [transitioning, setTransitioning] = useState<MuseumDoor | null>(null);
  const [randomizing, setRandomizing] = useState(false);
  const [randomGlyph, setRandomGlyph] = useState("✦");
  const [spotId, setSpotId] = useState<string | null>(null);
  const [portalOrigin, setPortalOrigin] = useState({ x: 50, y: 50 });

  useEffect(
    () => () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      if (randomIntervalRef.current !== null) {
        window.clearInterval(randomIntervalRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    function resetTransition() {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current = [];
      if (randomIntervalRef.current !== null) {
        window.clearInterval(randomIntervalRef.current);
        randomIntervalRef.current = null;
      }
      setTransitioning(null);
      setRandomizing(false);
      setSpotId(null);
    }

    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) resetTransition();
    }

    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("popstate", resetTransition);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("popstate", resetTransition);
    };
  }, []);

  function openDoor(door: MuseumDoor, element?: HTMLElement | null) {
    if (element) {
      const rect = element.getBoundingClientRect();
      setPortalOrigin({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height * 0.45,
      });
    } else {
      setPortalOrigin({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    }

    recordExploration({
      id: door.id,
      question: door.question,
      eyebrow: door.eyebrow,
      href: door.href,
    });
    setTransitioning(door);
    const timer = window.setTimeout(() => {
      setTransitioning(null);
      router.push(door.href);
    }, 760);
    timersRef.current.push(timer);
  }

  function openRandomDoor() {
    if (randomizing || transitioning) return;
    const candidates = doors.filter((door) => door.id !== "hot");
    const selected = candidates[Math.floor(Math.random() * candidates.length)];
    let tick = 0;
    let step = 0;
    setRandomizing(true);
    const interval = window.setInterval(() => {
      setRandomGlyph(randomGlyphs[tick % randomGlyphs.length]);
      tick += 1;
    }, 90);
    randomIntervalRef.current = interval;

    const scan = () => {
      setSpotId(candidates[step % candidates.length].id);
      step += 1;
      if (step < 12) {
        const scanTimer = window.setTimeout(scan, 70 + step * 24);
        timersRef.current.push(scanTimer);
        return;
      }

      window.clearInterval(interval);
      randomIntervalRef.current = null;
      setSpotId(selected.id);
      setRandomGlyph(
        randomGlyphs[Math.floor(Math.random() * randomGlyphs.length)],
      );
      const revealTimer = window.setTimeout(() => {
        const element = document.querySelector(
          `[data-door-id="${selected.id}"]`,
        ) as HTMLElement | null;
        setSpotId(null);
        setRandomizing(false);
        openDoor(selected, element);
      }, 680);
      timersRef.current.push(revealTimer);
    };

    const timer = window.setTimeout(scan, 140);
    timersRef.current.push(timer);
  }

  return (
    <>
      <main className="knowledge-home discovery-home" id="top">
      <section className="discovery-hero">
        <div className="discovery-sky" aria-hidden="true">
          <span className="sky-planet sky-planet-east">
            <Image
              src="/celestial/planets/pearl-gold-rings.webp"
              alt=""
              fill
              sizes="(max-width: 760px) 190px, (max-width: 1180px) 280px, 390px"
            />
          </span>
          <span className="sky-planet sky-planet-west">
            <Image
              src="/celestial/planets/earth-gold-rings.webp"
              alt=""
              fill
              sizes="(max-width: 760px) 82px, 130px"
            />
          </span>
          <span className="sky-haze sky-haze-one" />
          <span className="sky-haze sky-haze-two" />
          <span className="sky-arc sky-arc-one" />
          <span className="sky-arc sky-arc-two" />
          <span className="sky-star sky-star-one" />
          <span className="sky-star sky-star-two" />
          <span className="sky-star sky-star-three" />
          <span className="sky-meteor sky-meteor-one" />
          <span className="sky-meteor sky-meteor-two" />
          <span className="sky-meteor sky-meteor-three" />
        </div>

        <div className="discovery-shell wrap">
          <div className="discovery-main">
            <div className="discovery-heading">
              <span className="discovery-eyebrow">
                QUESTIONVERSE
              </span>
              <h1 className="golden-title">
                <span>世界有无数扇门</span>
                <span>每一扇门背后</span>
                <span>都有一个未知的答案</span>
              </h1>
              <p>从一个问题，走进更大的知识世界。</p>
            </div>

            <div className="discovery-search" id="explore-search">
              <QuestionSearch labelId="hall-question-label" />
              <span className="sr-only" id="hall-question-label">
                搜索一个你感兴趣的问题
              </span>
            </div>

            <div className="discovery-actions">
              <button
                className="discovery-random btn"
                type="button"
                onClick={openRandomDoor}
              >
                <span aria-hidden="true">
                  {randomizing ? randomGlyph : "✦"}
                </span>
                随机探索一个问题
              </button>
            </div>

            <div className="hall-portals">
              {doors.map((door) => (
                <HallPortal
                  key={door.id}
                  door={door}
                  onOpen={openDoor}
                  disabled={Boolean(transitioning) || randomizing}
                  spot={spotId === door.id}
                />
              ))}
            </div>

          </div>
        </div>
      </section>

      {randomizing && !transitioning && (
        <div className="knowledge-random-status" role="status" aria-live="polite">
          <span>{randomGlyph}</span>
          正在穿过不同的可能性
        </div>
      )}

      {transitioning && pathname === "/" && (
        <div
          className="knowledge-transition"
          role="status"
          aria-live="polite"
          style={
            {
              "--portal-x": `${portalOrigin.x}px`,
              "--portal-y": `${portalOrigin.y}px`,
            } as CSSProperties
          }
        >
          <span className="knowledge-portal-burst" />
          <span className="knowledge-transition-ring ring-one" />
          <span className="knowledge-transition-ring ring-two" />
          <span className="knowledge-transition-glyph">
            {transitioning.number}
          </span>
          <strong>{transitioning.question}</strong>
          <small>正在穿过知识之门，进入问题的世界</small>
        </div>
      )}

      </main>
    </>
  );
}
