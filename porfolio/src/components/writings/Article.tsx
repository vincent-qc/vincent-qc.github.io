import { use } from "react";
import Markdown, { type Options } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";

const markdownOptions: Options["remarkRehypeOptions"] = {
  handlers: {
    html(_, { value }: { value: string }) {
      // Markdown can group several breaks into one HTML block. Keep all other HTML literal.
      return value.split(/(<br\s*\/?>)/i).map((part, index) =>
        index % 2 === 1
          ? { type: "element", tagName: "br", properties: {}, children: [] }
          : { type: "text", value: part },
      );
    },
  },
};

export default function Article({ body }: { body: Promise<string> }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm, remarkMath]}
      remarkRehypeOptions={markdownOptions}
      rehypePlugins={[rehypeKatex]}
    >
      {use(body)}
    </Markdown>
  );
}
