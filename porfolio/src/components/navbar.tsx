const sections = [
  { label: "who i am", href: "#who-i-am", active: true },
  { label: "my work", href: "#my-work" },
  { label: "writings", href: "#writings" },
];

export default function Navbar() {
  return (
    <nav aria-label="Portfolio sections" className="ml-2">
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[24px] leading-none">
        {sections.map((section) => (
          <li key={section.href}>
            <a
              href={section.href}
              className={[
                "text-[18px] inline-block pb-1 transition-colors hover:text-neutral-500",
                section.active ? "border-b-2 border-neutral-950" : "",
              ].join(" ")}
            >
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
