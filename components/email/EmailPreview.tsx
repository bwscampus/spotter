"use client";

import { useRef } from "react";

/** One email drawn as an email app would, as tall as it is (a same-origin srcDoc, so its height can be read). */
export function EmailPreview({ title, html, className }: { title: string; html: string; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  return (
    <iframe
      ref={frame}
      title={title}
      srcDoc={html}
      // Nothing in it runs, and its links don't open from the preview.
      sandbox="allow-same-origin"
      className={className ?? "block w-full rounded-tile border border-rule bg-white"}
      style={{ height: 560 }}
      onLoad={() => {
        const doc = frame.current?.contentDocument;
        if (frame.current && doc) frame.current.style.height = `${doc.documentElement.scrollHeight}px`;
      }}
    />
  );
}
