export const GITHUB_REPO_URL = "https://github.com/elreco/retro";

function GithubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 .5C5.73.5.75 5.49.75 11.78c0 5.03 3.26 9.3 7.78 10.81.57.1.78-.25.78-.55 0-.27-.01-1.18-.02-2.14-3.17.69-3.84-1.35-3.84-1.35-.52-1.33-1.27-1.68-1.27-1.68-1.04-.71.08-.7.08-.7 1.14.08 1.75 1.17 1.75 1.17 1.02 1.74 2.67 1.24 3.32.95.1-.73.4-1.24.72-1.52-2.53-.29-5.19-1.27-5.19-5.64 0-1.25.45-2.27 1.17-3.07-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.14 1.17a10.9 10.9 0 0 1 5.71 0c2.18-1.48 3.14-1.17 3.14-1.17.62 1.58.23 2.75.11 3.04.73.8 1.17 1.82 1.17 3.07 0 4.38-2.67 5.35-5.21 5.64.41.35.77 1.05.77 2.12 0 1.53-.01 2.76-.01 3.14 0 .3.2.65.79.55 4.51-1.51 7.77-5.78 7.77-10.81C23.25 5.49 18.27.5 12 .5z" />
    </svg>
  );
}

/** Header link to the source code; the label slides in on hover. */
export function GithubLink() {
  return (
    <a
      href={GITHUB_REPO_URL}
      target="_blank"
      rel="noreferrer"
      className="group hidden rounded-xl px-3 py-2 text-sm font-semibold text-[#3f5f4e] transition hover:bg-white/70 hover:text-[#2f7a57] md:inline-flex md:items-center md:gap-2"
      aria-label="View the source on GitHub"
    >
      <GithubMark className="h-4 w-4 fill-current" />
      <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover:max-w-[11rem] group-hover:opacity-100">
        View on GitHub
      </span>
    </a>
  );
}

/** Large call to action for the dark "open source" section. */
export function GithubButton({ className = "" }: { className?: string }) {
  return (
    <a
      href={GITHUB_REPO_URL}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white px-6 py-3.5 font-semibold text-[#2f3c34] transition hover:bg-[#B7F0D1] ${className}`}
    >
      <GithubMark className="h-5 w-5 fill-current" />
      View on GitHub
    </a>
  );
}
