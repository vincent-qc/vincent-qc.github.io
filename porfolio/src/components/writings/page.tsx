import { lazy, Suspense } from "react";

const Article = lazy(() => import("./Article"));

type Preview = { title: string; date: string; url: string; minutes: number; subtitle?: string };

const previews = import.meta.glob<Preview>("/writings/*/main.md", {
  query: "?preview",
  import: "default",
  eager: true,
});

const formatDate = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

const files = import.meta.glob<string>("/writings/*/main.md", {
  query: "?raw",
  import: "default",
});

const posts = Object.entries(files)
  .map(([path, load]) => {
    const { url: slug, ...preview } = previews[path];
    return { ...preview, url: `/writings/${slug}/`, load };
  })
  .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "en", { numeric: true }));

const path = location.pathname.replace(/\/?$/, "/");
const post = posts.find(({ url, title }) =>
  path === url || path === `/writings/${encodeURIComponent(title)}/`
);
const body = post?.load();

if (post && path !== post.url) {
  history.replaceState(history.state, "", post.url + location.search + location.hash);
}

export function ReadingView() {
  return (
    <div className="article-column type-content leading-6 lg:leading-reading">
      <a href="/writings" className="mb-6 inline-block text-muted hover:text-ink hover:underline">
        ← writings
      </a>
      {post && body ? (
        <article className="writing">
          <title>{post.title}</title>
          <h1 className="mb-10 type-3xl font-bold leading-heading lg:type-5xl">
            {post.title}
          </h1>
          <Suspense fallback={null}>
            <Article body={body} />
          </Suspense>
        </article>
      ) : (
        <p>Writing not found.</p>
      )}
    </div>
  );
}

export default function Writings() {
  return (
    <div className="scroll-panel overflow-auto">
      <ul className="content-column space-y-16">
        {!posts.length && <li>No writings yet.</li>}
        {posts.map(({ title, url, date, minutes, subtitle }) => (
          <li key={url}>
            <article className="relative">
              <h2 className="section-heading writing-heading type-subtitle font-semibold leading-heading text-pretty wrap-anywhere">
                <a href={url} className="underline-offset-4 after:absolute after:inset-0 hover:underline">
                  <span>{title}</span>
                </a>
              </h2>
              <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 type-sm text-muted lg:type-small">
                <time dateTime={date}>{formatDate.format(new Date(date))}</time>
                <span aria-hidden="true">·</span>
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
