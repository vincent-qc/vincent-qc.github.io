import sections from "./projects.json";

export default function ProjectPage() {
  return (
    <div className="scroll-panel space-y-12 overflow-y-auto">
      {Object.entries(sections).map(([title, entries]) => (
        <section key={title} className="content-column space-y-4">
          <h2 className="section-heading type-subtitle font-semibold leading-7 lg:leading-8">{title}</h2>
          <div className="type-content space-y-6">
            {entries.map(({ name, description, link }) => (
              <div key={name}>
                <h3>
                  <a href={link} target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">
                    {name}
                  </a>
                </h3>
                <p className="mt-1 leading-6 text-muted lg:leading-normal">{description}</p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
