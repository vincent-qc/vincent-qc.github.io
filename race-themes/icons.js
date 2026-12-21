// Tiny landmarks for the neighborhood picker, in the same palette as the models.
const icons = {
  sf: [
    'All SF',
    '<path fill="#82ae65" d="M0 37L13 16L24 32L44 23L58 38Z"/><path fill="#6699ad" d="M37 32V8Q42 -2 47 8V32"/><path fill="#f8f2da" d="M44 32L51 10L58 32"/><path fill="#67bcd1" d="M1 36H57L49 41H7Z"/><path stroke="#c74529" stroke-width="3" fill="none" d="M2 32H54M12 36V10M33 36V10M3 31L12 12L18 22H27L33 12L49 32"/>',
  ],
  downtown: [
    'Downtown',
    '<path fill="#df9370" d="M3 39V24H21V39"/><path fill="#6a9bb7" d="M19 39V10L22 4H32L35 10V39Z"/><path fill="#416989" d="M27 5H32L35 10V39H27"/><path stroke="#b1d3df" stroke-width="2" d="M19 13H35M19 19H35M19 25H35M19 31H35"/><path fill="#fff5dd" d="M33 39L44 5 54 39"/><path fill="#a1b8bc" d="M44 5L54 39H44"/><path stroke="#466782" stroke-width="2" d="M37 34H50M39 29H49M41 24H47"/>',
  ],
  mission: [
    'Mission Bay',
    '<path fill="#728ba2" d="M4 10H24V39H4M34 17H54V39H34"/><path stroke="#b77245" stroke-width="3" d="M5 39V9H23V39M35 39V16H53V39M14 10V39M44 16V39"/><path stroke="#415c77" stroke-width="3" d="M7 18H21M7 25H21M7 32H21M37 25H51M37 32H51"/><path stroke="#70b2c6" stroke-width="4" d="M24 20L34 31M24 31L34 20"/><path fill="#8bb04e" d="M0 39L8 28 16 39M41 39L50 27 58 39"/>',
  ],
  presidio: [
    'Presidio',
    '<path fill="#487e58" d="M0 39L8 18 16 39M41 39L50 12 58 39"/><path fill="#cb764b" d="M13 19L17 11 25 6H32L40 11 44 19Z"/><path fill="#e59a67" d="M13 19L17 11 25 6H29L24 18Z"/><path stroke="#dfa973" stroke-width="5" d="M16 21V38M24 21V38M33 21V38M41 21V38"/><path stroke="#a35c3c" stroke-width="4" d="M11 20H46M10 37H47"/><path fill="#d5955e" d="M26 7V3H31V7"/>',
  ],
  wharf: [
    'Wharf',
    '<path fill="#e7c492" d="M5 38V26H22V15H35V26H52V38Z"/><path fill="#35837d" d="M1 28L6 21H51L56 28M20 15L28 1 37 15"/><path fill="#f5d7ac" d="M22 15H35V37H22Z"/><circle cx="28.5" cy="21" r="5" fill="#fffcf4" stroke="#3d5770" stroke-width="2"/><path stroke="#3d5770" stroke-width="4" d="M10 31V37M17 31V37M40 31V37M47 31V37M28.5 30V37"/><path stroke="#56b7d3" stroke-width="3" d="M2 38H55"/>',
  ],
  residential: [
    'Residential',
    ['#e37867', '#f2bf5d', '#60b09f']
      .map(
        (color, i) =>
          '<g transform="translate(' +
          (i * 17 + 3) +
          ' ' +
          (8 - i * 3) +
          ')"><path fill="' +
          color +
          '" d="M0 13L8 4 16 13V31H0Z"/><path stroke="#4e5670" stroke-width="3" fill="none" d="M-1 14L8 4 17 14"/><path stroke="#fff2cf" stroke-width="4" d="M5 15V20M11 15V20M11 23V30"/><path stroke="#40506b" stroke-width="4" d="M5 23V31"/></g>',
      )
      .join(''),
  ],
  valley: [
    'Valley',
    '<ellipse fill="#82ad53" cx="29" cy="30" rx="28" ry="10"/><path fill="#45677b" d="M3 18H55V27A26 9 0 0 1 3 27Z"/><ellipse fill="#96b0be" cx="29" cy="18" rx="26" ry="10"/><ellipse fill="#83ad55" cx="29" cy="18" rx="20" ry="6" stroke="#f6faf9" stroke-width="5"/><path fill="#46835b" d="M18 21L25 6 32 21M28 20L34 10 40 20"/><path fill="#5b9659" d="M2 39L8 24 14 39"/>',
  ],
}
export function themeButton(theme) {
  const button = document.createElement('button')
  const [label, art] = icons[theme.id]
  button.title = theme.name
  button.setAttribute('aria-label', theme.name)
  button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 58 43">' + art + '</svg>' + label
  return button
}
