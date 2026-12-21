import { motion, useReducedMotion } from "motion/react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const files = import.meta.glob<string>("/writings/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});

const posts = Object.entries(files)
  .map(([path, body]) => ({ title: path.slice("/writings/".length, -3), body }))
  .sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));

export default function Writings({ path }: { path?: string }) {
  const reduceMotion = useReducedMotion();

  if (path) {
    const post = posts.find(({ title }) => path.replace(/\/$/, "") === "/writings/" + encodeURIComponent(title));
    return (
      <div className="mx-auto max-w-3xl px-6 py-10 lg:py-16">
        <a
          href="/writings/"
          className="mb-6 inline-block text-neutral-600 hover:text-black hover:underline"
        >
          ← writings
        </a>
        {post ? (
          <article className="writing text-[17px] leading-8 lg:text-lg">
            <title>{post.title}</title>
            <h1 className="mb-10 text-3xl font-bold lg:text-5xl">{post.title}</h1>
            <Markdown remarkPlugins={[remarkGfm]}>{post.body}</Markdown>
          </article>
        ) : (
          <p>Writing not found.</p>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-auto p-4 [scrollbar-width:none]">
      <motion.ul
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="space-y-4 text-[15px] leading-6 lg:mx-auto lg:w-9/10 lg:text-lg lg:leading-8"
      >
        {!posts.length && <li>No writings yet.</li>}
        {posts.map(({ title }) => (
          <li key={title}>
            <a href={`/writings/${encodeURIComponent(title)}`} className="font-semibold wrap-anywhere hover:underline">
              {title}
            </a>
          </li>
        ))}
      </motion.ul>
    </div>
  );
}
