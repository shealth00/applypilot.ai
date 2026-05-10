import Link from "next/link";

import type { ApplicationRow, ApplicationStatus } from "@/data/sample-applications";
import { sampleApplications } from "@/data/sample-applications";

const statusStyles: Record<ApplicationStatus, string> = {
  draft:
    "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100",
  applied:
    "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  screening:
    "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  interview:
    "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100",
  offer:
    "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  rejected: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
  withdrawn:
    "bg-zinc-200 text-zinc-700 dark:bg-zinc-600 dark:text-zinc-200",
  accepted:
    "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:bg-teal-200",
};

function StatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ${statusStyles[status]}`}
    >
      {status}
    </span>
  );
}

function ApplicationCard({ row }: { row: ApplicationRow }) {
  return (
    <article className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            {row.role}
          </h2>
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
            {row.company}
          </p>
        </div>
        <StatusBadge status={row.status} />
      </div>
      <dl className="mt-3 grid gap-1 text-sm text-zinc-600 dark:text-zinc-400 sm:grid-cols-2">
        <div>
          <dt className="sr-only">Source</dt>
          <dd>Via {row.source}</dd>
        </div>
        <div className="sm:text-right">
          <dt className="sr-only">Applied</dt>
          <dd>Applied {row.appliedOn}</dd>
        </div>
      </dl>
    </article>
  );
}

export default function ApplicationsPage() {
  return (
    <div className="flex min-h-full flex-col bg-zinc-50 dark:bg-zinc-950">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
        <header className="mb-8">
          <p className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            applypilot.ai
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Applications
          </h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Sample pipeline view. Backend domain models live in{" "}
            <code className="rounded bg-zinc-200/80 px-1 py-0.5 text-xs dark:bg-zinc-800">
              src/applypilot/
            </code>
            ; this UI will wire up to real data next.
          </p>
        </header>

        <ul className="flex flex-col gap-4">
          {sampleApplications.map((row) => (
            <li key={row.id}>
              <ApplicationCard row={row} />
            </li>
          ))}
        </ul>

        <p className="mt-8 text-center">
          <Link
            href="/"
            className="text-sm font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600 dark:text-zinc-100 dark:hover:text-zinc-300"
          >
            Back home
          </Link>
        </p>
      </div>
    </div>
  );
}
