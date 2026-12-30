import { use } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function Article({ body }: { body: Promise<string> }) {
  return <Markdown remarkPlugins={[remarkGfm]}>{use(body)}</Markdown>;
}
