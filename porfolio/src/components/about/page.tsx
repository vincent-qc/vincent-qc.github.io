import { motion } from "motion/react";

export default function AboutPage() {
  return (
    <div className="overflow-y-auto p-4 [scrollbar-width:none]">
      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="text-[15px] leading-6 lg:mx-auto lg:w-9/10 lg:text-lg lg:leading-8"
      >
        <span className="block text-balance">
          I'm Vincent&nbsp;Qi, a&nbsp;CS student at Carnegie Mellon&nbsp;University.
        </span>
        <span className="block text-balance">
          This summer, I'll be joining{" "}
          <a href="https://www.janestreet.com/" target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">
            Jane&nbsp;Street
          </a>{" "}
          to work on&nbsp;ML. Previously, I&nbsp;worked on applied foundation @&nbsp;
          <a href="https://openai.com/" target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">
            OpenAI
          </a>
          , and reinforcement learning evals&nbsp;@&nbsp;
          <a href="https://mercor.com/" target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">
            Mercor
          </a>.
        </span>
        <span className="block mt-[1lh] text-pretty">
          My research interests include reinforcement learning, model alignment,
          and ml infrastructure. I'm particularly interested in multi-agent world
          models and their applications in RL. As&nbsp;always, I enjoy drawing, skiing,
          competition programming, and
          experimenting with computer&nbsp;graphics.
        </span>
        <span className="block mt-[1lh] text-balance">
          Welcome to my page, and feel free to reach&nbsp;out&nbsp;:)
        </span>
        <span className="mt-4 flex items-center gap-5">
          <a href="mailto:vincent.qi.2006@gmail.com" className="transition-opacity hover:opacity-60">
            <img src="/contact/email.png" alt="Email Vincent" className="size-6 brightness-0" />
          </a>
          <a href="https://github.com/vincent-qc" target="_blank" rel="noopener noreferrer" className="transition-opacity hover:opacity-60">
            <img src="/contact/github.png" alt="GitHub" className="size-6 brightness-0" />
          </a>
          <a href="https://www.linkedin.com/in/vincent-qi-777571250/" target="_blank" rel="noopener noreferrer" className="transition-opacity hover:opacity-60">
            <img src="/contact/linkedin.png" alt="LinkedIn" className="size-6 brightness-0" />
          </a>
        </span>
      </motion.p>
    </div>
  );
}
