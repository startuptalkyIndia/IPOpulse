import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Globe } from "lucide-react";
import { EmbedBuilder } from "@/components/embed/EmbedBuilder";

export const metadata: Metadata = {
  title: { absolute: "Embed IPOpulse on your blog or website — free GMP widget" },
  description:
    "Embed live IPO GMP, subscription status, and allotment data on your blog or website. One iframe tag, free, no API key needed.",
  alternates: { canonical: "/embed" },
};

export default function EmbedPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-indigo-600">
        <ArrowLeft className="w-4 h-4" /> Home
      </Link>

      <div>
        <div className="flex items-center gap-2 mb-1">
          <Globe className="w-6 h-6 text-indigo-600" />
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Embed IPOpulse on your site</h1>
        </div>
        <p className="text-sm text-gray-600 max-w-3xl">
          Free, lightweight iframe widgets for finfluencers, finance bloggers, and broker review sites. Live GMP +
          IPO data, refreshed every page load. No API key, no signup.
        </p>
      </div>

      <EmbedBuilder />

      <section>
        <h2 className="text-base font-semibold text-gray-900 mb-2">FAQ</h2>
        <div className="space-y-3 text-sm text-gray-700">
          <div>
            <h3 className="font-semibold text-gray-900">Is it really free?</h3>
            <p className="text-gray-600 mt-1">Yes — free forever. We track usage anonymously to size capacity, and clicks from the widget go to IPOpulse with a `utm_source=embed` tag for our own analytics. We never collect your visitors&apos; data.</p>
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">How fresh is the data?</h3>
            <p className="text-gray-600 mt-1">GMP updates whenever our editor logs a new entry (typically 2-3 times daily during live IPOs). Subscription status updates 4× during an IPO window. The widget reads the latest each time someone loads your page.</p>
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Can I customize it?</h3>
            <p className="text-gray-600 mt-1">Yes: choose the number of rows, Mainboard or SME, light or dark, and an accent colour above. For anything beyond that, drop us a line at <Link className="underline" href="/contact">Contact</Link>.</p>
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Are backlinks allowed?</h3>
            <p className="text-gray-600 mt-1">Welcomed. Each row links to the IPO page on IPOpulse, with a small &quot;Powered by IPOpulse&quot; footer. Removing the footer is fine for non-commercial use; please keep it for monetized sites.</p>
          </div>
        </div>
      </section>

      <div className="card bg-indigo-50 border-indigo-100">
        <p className="text-sm text-indigo-900 leading-relaxed">
          <strong>Are you a finfluencer or finance blogger?</strong> Email{" "}
          <a className="underline" href="mailto:connect@startuptalky.com">connect@startuptalky.com</a> and
          we&apos;ll consider building you a custom-themed widget or featuring you in our content roundup.
        </p>
      </div>
    </div>
  );
}
