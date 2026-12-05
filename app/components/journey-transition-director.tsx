"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  journeyStageIndex,
  runJourneyTransition,
} from "@/lib/journey-transition";

export function JourneyTransitionDirector() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    function handleJourneyLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest<HTMLAnchorElement>("a[href]");
      if (
        !anchor ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }

      const url = new URL(anchor.href, window.location.href);
      if (
        url.origin !== window.location.origin ||
        journeyStageIndex(pathname) === null ||
        journeyStageIndex(url.pathname) === null ||
        url.pathname === pathname
      ) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      runJourneyTransition(
        router,
        `${url.pathname}${url.search}${url.hash}`,
        pathname,
        url.pathname,
      );
    }

    document.addEventListener("click", handleJourneyLink, true);
    return () => document.removeEventListener("click", handleJourneyLink, true);
  }, [pathname, router]);

  return null;
}
