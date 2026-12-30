import { lazy, Suspense } from "react";

const Article = lazy(() => import("./Article"));

type Preview = { date?: string; minutes: number; subtitle?: string };

const previews = import.meta.glob<Preview>("/writings/*.md", {
  query: "?preview",
  import: "default",
  eager: true,
});

const formatDate = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

const files = import.meta.glob<string>("/writings/*.md", {
  query: "?raw",
  import: "default",
});

const posts = Object.entries(files)
  .map(([path, load]) => {
    const title = path.slice("/writings/".length, -3);
    const url = "/writings/" + encodeURIComponent(title);
    const body = location.pathname.replace(/\/$/, "") === url ? load() : null;
    return { title, url, body, ...previews[path] };
  })
  .sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));

export default function Writings({ path }: { path?: string }) {
  if (path) {
    const post = posts.find(({ url }) => path.replace(/\/$/, "") === url);
    return (
      <div className="article-column type-content leading-6 lg:leading-reading">
        <a href="/writings" className="mb-6 inline-block text-muted hover:text-ink hover:underline">
          ← writings
        </a>
        {post?.body ? (
          <article className="writing">
            <title>{post.title}</title>
            <h1 className="mb-10 type-3xl font-bold leading-heading lg:type-5xl">
              {post.title}
            </h1>
            <Suspense fallback={null}>
              <Article body={post.body} />
            </Suspense>
          </article>
        ) : (
          <p>Writing not found.</p>
        )}
      </div>
    );
  }

  return (
    <div className="scroll-panel overflow-auto">
      <ul className="content-column space-y-16">
        {!posts.length && <li>No writings yet.</li>}
        {posts.map(({ title, url, date, minutes, subtitle }) => (
          <li key={title}>
            <article className="relative">
              <h2 className="section-heading writing-heading type-subtitle font-semibold leading-heading text-pretty wrap-anywhere">
                <a href={url} className="underline-offset-4 after:absolute after:inset-0 hover:underline">
                  <span>{title}</span>
                </a>
              </h2>
              <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 type-sm text-muted lg:type-small">
                {date && (
                  <>
                    <time dateTime={date}>{formatDate.format(new Date(date))}</time>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>{minutes} min read</span>
              </p>
              {subtitle && <p className="mt-3 max-w-prose type-content-small leading-normal text-pretty text-muted italic">{subtitle}</p>}
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
