"use client";

import { useState } from "react";

export default function CopyButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      onClick={copy}
      className={`shrink-0 text-sm font-medium px-4 py-2 rounded-xl transition-colors border ${
        copied
          ? "bg-green-50 border-green-200 text-green-700"
          : "bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-700"
      }`}
    >
      {copied ? "Copied!" : "Copy Link"}
    </button>
  );
}
