import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { entrance } from "../../styles/motion";

export default function AboutPage() {
  const reducedMotion = useReducedMotion();

  return (
    <div className="scroll-panel overflow-y-auto">
      <div className="content-column type-content leading-6 lg:leading-reading xl:@container xl:mr-0 xl:text-justify">
        <m.div {...entrance("body", reducedMotion)} className="paragraphs">
          <p>I'm Vincent&nbsp;Qi, a CS student at Carnegie Mellon University.</p>
          <p>
            This summer, I'll be joining{" "}
            <a href="https://www.janestreet.com/" target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">
              Jane&nbsp;Street
            </a>{" "}
            to work on Machine Learning. Previously, I worked on Integrity Foundations at{" "}
            <a href="https://openai.com/" target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">
              OpenAI
            </a>
            , and reinforcement learning evals at{" "}
            <a href="https://mercor.com/" target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">
              Mercor
            </a>.
          </p>
          <p>
            My research interests include reinforcement learning, model alignment,
            and ML infrastructure. I'm particularly interested in multi-agent world
            models and their applications in RL. As always, I like drawing, skiing,
            competition programming, and
            experimenting with computer graphics.
          </p>
          <p>
            Welcome to my page, and feel free to reach out&nbsp;:)
          </p>
        </m.div>
        <m.div {...entrance("contacts", reducedMotion)} className="contact-row">
          <a href="mailto:vincent.qi.2006@gmail.com">
            <img src="/contact/email.svg" alt="Email Vincent" />
          </a>
          <a href="https://github.com/vincent-qc" target="_blank" rel="noopener noreferrer">
            <img src="/contact/github.svg" alt="GitHub" />
          </a>
          <a href="https://www.linkedin.com/in/vincent-qi-777571250/" target="_blank" rel="noopener noreferrer">
            <img src="/contact/linkedin.svg" alt="LinkedIn" />
          </a>
        </m.div>
      </div>
    </div>
  );
}
