"use client";

import { flushSync } from "react-dom";

type JourneyRouter = {
  push: (href: string) => void;
};

type TransitionDocument = Document & {
  startViewTransition?: (
    update: () => void | Promise<void>,
  ) => { finished: Promise<void> };
};

const stageIndexBySegment: Record<string, number> = {
  "time-machine": 0,
  "epoch-echo": 1,
  factors: 2,
  collision: 3,
  rethink: 4,
};

const adjacentTransitions: Record<string, string> = {
  "0-1": "time-to-echo",
  "1-2": "echo-to-factors",
  "2-3": "factors-to-collision",
  "3-4": "collision-to-rethink",
};

export function journeyStageIndex(pathname: string) {
  const match = pathname.match(
    /^\/question\/postgrad-or-job\/(time-machine|epoch-echo|factors|collision|rethink)(?:\/|$)/,
  );
  return match ? stageIndexBySegment[match[1]] : null;
}

function transitionName(fromPath: string, toPath: string) {
  const from = journeyStageIndex(fromPath);
  const to = journeyStageIndex(toPath);
  if (from === null || to === null) return "";

  if (from === to) return "collision-detail";

  const adjacent = adjacentTransitions[`${from}-${to}`];
  if (adjacent) return adjacent;

  const reverse = adjacentTransitions[`${to}-${from}`];
  if (reverse) return `${reverse}-reverse`;

  return to > from ? "journey-forward" : "journey-backward";
}

export function runJourneyTransition(
  router: JourneyRouter,
  href: string,
  fromPath: string,
  toPath: string,
) {
  const transitionDocument = document as TransitionDocument;
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const name = transitionName(fromPath, toPath);
  const root = document.documentElement;

  if (!name || reduceMotion || !transitionDocument.startViewTransition) {
    router.push(href);
    return;
  }

  root.dataset.journeyTransition = name;
  const transition = transitionDocument.startViewTransition(() => {
    flushSync(() => router.push(href));
  });

  transition.finished.finally(() => {
    delete root.dataset.journeyTransition;
  });
}
