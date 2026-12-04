"use client";

import { useState } from "react";
import { Code, Copy, Check } from "lucide-react";
import { BG, EMBED_DEFAULTS, MIN_CONTRAST, contrast, embedHeight, embedQuery, type EmbedOptions } from "@/lib/embed-params";

const ORIGIN = "https://ipopulse.talkytools.com";

type Widget = "gmp" | "subscription";

export function EmbedBuilder() {
  const [o, setO] = useState<EmbedOptions>(EMBED_DEFAULTS);
  const [widget, setWidget] = useState<Widget>("gmp");
  const [copied, setCopied] = useState(false);
  const q = embedQuery(o);
  const tooFaint = contrast(o.accent, BG[o.theme]) < MIN_CONTRAST;
  const h = embedHeight(o.rows);
  const snippet = `<iframe
  src="${ORIGIN}/embed/${widget}${q}"
  width="560"
  height="${h}"
  frameborder="0"
  scrolling="no"
  style="border:1px solid ${o.theme === "dark" ? "#374151" : "#e5e7eb"};border-radius:8px;max-width:100%"
  title="${widget === "gmp" ? "Live IPO GMP" : "Live IPO subscription"} — IPOpulse"
></iframe>`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the snippet is selectable below */
    }
  };

  const label = "block text-xs font-medium text-gray-700 mb-1";
  const input = "w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm bg-white";

  return (
    <div className="space-y-6" data-testid="embed-builder">
      <div className="card grid grid-cols-2 md:grid-cols-5 gap-4">
        <div>
          <label className={label} htmlFor="eb-widget">Widget</label>
          <select id="eb-widget" className={input} value={widget} onChange={(e) => setWidget(e.target.value as Widget)}>
            <option value="gmp">GMP (live + upcoming)</option>
            <option value="subscription">Subscription (open IPOs)</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor="eb-rows">Rows</label>
          <select id="eb-rows" className={input} value={o.rows} onChange={(e) => setO({ ...o, rows: Number(e.target.value) })}>
            {[3, 5, 7, 10].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="eb-type">IPO type</label>
          <select id="eb-type" className={input} value={o.type} onChange={(e) => setO({ ...o, type: e.target.value as EmbedOptions["type"] })}>
            <option value="all">Mainboard + SME</option>
            <option value="mainboard">Mainboard only</option>
            <option value="sme">SME only</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor="eb-theme">Theme</label>
          <select id="eb-theme" className={input} value={o.theme} onChange={(e) => setO({ ...o, theme: e.target.value as EmbedOptions["theme"] })}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor="eb-accent">Accent colour</label>
          <input
            id="eb-accent"
            type="color"
            className="h-9 w-full rounded-md border border-gray-300 bg-white p-1"
            value={`#${o.accent}`}
            onChange={(e) => setO({ ...o, accent: e.target.value.slice(1).toLowerCase() })}
          />
        </div>
      </div>
      {tooFaint && (
        <p role="status" className="text-xs text-amber-700">
          That colour is too faint on the {o.theme} theme, so the widget will use the default indigo instead.
        </p>
      )}

      <section>
        <h2 className="text-base font-semibold text-gray-900 mb-2">Live preview</h2>
        <div className={`card p-0 overflow-hidden flex justify-center py-6 ${o.theme === "dark" ? "bg-gray-800" : "bg-gray-50"}`}>
          <iframe
            key={`${widget}${q}`}
            src={`/embed/${widget}${q}`}
            width="560"
            height={h}
            frameBorder="0"
            scrolling="no"
            title="Live IPO widget preview"
            style={{ border: `1px solid ${o.theme === "dark" ? "#374151" : "#e5e7eb"}`, borderRadius: 8, maxWidth: "100%" }}
          />
        </div>
      </section>

      <section>
        <div className="flex items-center gap-2 mb-2">
          <Code className="w-5 h-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-gray-900">Copy + paste this HTML</h2>
          <button
            type="button"
            aria-live="polite"
            onClick={copy}
            className="ml-auto inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre tabIndex={0} className="bg-gray-900 text-gray-100 rounded-lg p-4 overflow-x-auto text-xs font-mono whitespace-pre" data-testid="embed-snippet">
          {snippet}
        </pre>
        <p className="text-xs text-gray-500 mt-2">
          Works in WordPress (HTML block), Ghost, Substack, plain HTML: anywhere &lt;iframe&gt; is allowed. Please keep
          the small &quot;Powered by IPOpulse&quot; credit inside the widget.
        </p>
      </section>
    </div>
  );
}
