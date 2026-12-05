"use client";

import {
  useEffect,
  useRef,
  type IframeHTMLAttributes,
} from "react";

export const DEFAULT_EMBEDDED_CHROME = [
  ".journey-global-nav",
  "body > header.nav",
  "body > header.topbar",
  "body > .brand",
];

export function prepareEmbeddedTreaFrame(
  frame: HTMLIFrameElement | null,
  selectors = DEFAULT_EMBEDDED_CHROME,
) {
  const document = frame?.contentDocument;
  if (!document?.head) return;

  const styleId = "zhiyin-embedded-navigation-override";
  document.getElementById(styleId)?.remove();

  const style = document.createElement("style");
  style.id = styleId;
  style.textContent = `${selectors.join(",")}{display:none!important}`;
  document.head.appendChild(style);
}

type EmbeddedTreaFrameProps = IframeHTMLAttributes<HTMLIFrameElement> & {
  chromeSelectors?: string[];
};

export function EmbeddedTreaFrame({
  chromeSelectors,
  onLoad,
  ...props
}: EmbeddedTreaFrameProps) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    prepareEmbeddedTreaFrame(frameRef.current, chromeSelectors);
  }, [chromeSelectors]);

  return (
    <iframe
      {...props}
      ref={frameRef}
      onLoad={(event) => {
        prepareEmbeddedTreaFrame(event.currentTarget, chromeSelectors);
        onLoad?.(event);
      }}
    />
  );
}
