import { motion, useReducedMotion } from "motion/react";
import sections from "./projects.json";

export default function ProjectPage() {
  const reduceMotion = useReducedMotion();

  return (
    <div className="space-y-8 overflow-y-auto p-4 [scrollbar-width:none]">
      {Object.entries(sections).map(([title, entries], index) => (
        <motion.section
          key={title}
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: index * 0.1 }}
          className="space-y-4 lg:mx-auto lg:w-9/10"
        >
          <h2 className="flex items-center gap-4 text-xl font-semibold after:h-px after:flex-1 after:bg-neutral-300 lg:text-2xl">
            {title}
          </h2>
          {entries.map(({ name, description, link }) => (
            <div key={name}>
              <h3 className="font-bold">
                <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {name}
                </a>
              </h3>
              <p className="mt-1 text-sm leading-6 text-neutral-700">{description}</p>
            </div>
          ))}
        </motion.section>
      ))}
    </div>
  );
}
