const transitions = {
  title: { type: "spring", duration: 2, delay: 0.5 },
  tabs: { type: "spring", duration: 1, delay: 1 },
  body: { duration: 0.5, delay: 1.5 },
  contacts: { duration: 0.5, delay: 2 },
} as const;

// Start the island halfway between the tabs and the body, in seconds.
export const islandDelay = (transitions.tabs.delay + transitions.body.delay) / 2;

export function entrance(part: keyof typeof transitions, skip: boolean | null) {
  return {
    initial: skip ? false as const : { opacity: 0, y: part === "title" ? 20 : 10 },
    animate: { opacity: 1, y: 0 },
    transition: transitions[part],
  };
}
