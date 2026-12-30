// The website can predict the map from a seed while the full scene loads.
export function chooseLayout(
  rand,
  {
    fenceUp = rand() < 0.5,
    bridgeRight = rand() < 0.5,
    hallsSwapped = rand() < 0.5,
    stairUp = rand() < 0.5,
  } = {},
) {
  return { fenceUp, bridgeRight, hallsSwapped, stairUp }
}

export const layoutIndex = (p) =>
  (p.stairUp ? 8 : 0) +
  (p.hallsSwapped ? 4 : 0) +
  (p.bridgeRight ? 2 : 0) +
  (p.fenceUp ? 1 : 0)
