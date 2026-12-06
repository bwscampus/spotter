"use client";

import { useRef } from "react";

/** One email, drawn as an email app would, as tall as it is (same-origin srcDoc, so its height can be read). */
export function EmailFrame({ title, html }: { title: string; html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  return (
    <iframe
      ref={frame}
      title={title}
      srcDoc={html}
      className="block w-full rounded-tile border border-rule bg-white"
      style={{ height: 640 }}
      onLoad={() => {
        const doc = frame.current?.contentDocument;
        if (frame.current && doc) frame.current.style.height = `${doc.documentElement.scrollHeight}px`;
      }}
    />
  );
}
