// Explicitly selected islands can finish immediately.
// The portfolio advances the same builders in short slices for hidden scenes.
export function finish(steps) {
  let result
  do {
    result = steps.next()
  } while (!result.done)
  return result.value
}
