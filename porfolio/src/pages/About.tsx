import Navbar from "../components/navbar";

export default function AboutPage() {
  return (
    <section
      id="who-i-am"
      className="w-full h-full bg-white flex flex-row justify-end px-32 py-48"
    >
      <div className="w-[40%] flex flex-col gap-4">
        <p className="text-[48px] leading-none">Vincent's Portfolio</p>
        <Navbar />
        <p className="ml-2 text-[18px]">
          Hi, I'm Vincent Qi, a computer science student at cmu.
          <br />
          <br />
          I'm currently a Member of Technical Staff Intern @ <b>OpenAI</b>,
          where I work on the model integrity team. Previously, I also worked at{" "}
          Mercor, where I developed RL environments & data pipelines.
          <br />
          <br />
          My research interests include reinforcement learning, model alignment,
          and ml infrastructure. I also enjoy drawing, competitive programming,
          skiing in vancouver, and <u>writing</u>.
          <br />
          <br />
          Feel free to <u>reach out</u>, and I'm always open to meeting new
          people.
        </p>
      </div>
    </section>
  );
}
