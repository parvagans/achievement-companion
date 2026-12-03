// Shared, static glass artwork. Light is painted into the faces and bevels.
export const PS2_CRYSTAL_ART = `url("data:image/svg+xml,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 450 140">
  <defs>
    <linearGradient id="top" x1="13%" y1="0%" x2="85%" y2="100%">
      <stop stop-color="#effaff" stop-opacity=".94"/>
      <stop offset=".26" stop-color="#8ecfff" stop-opacity=".74"/>
      <stop offset=".63" stop-color="#3758cf" stop-opacity=".35"/>
      <stop offset="1" stop-color="#9ea5ff" stop-opacity=".60"/>
    </linearGradient>
    <linearGradient id="front" x1="0%" y1="12%" x2="76%" y2="100%">
      <stop stop-color="#ddebff" stop-opacity=".49"/>
      <stop offset=".33" stop-color="#596791" stop-opacity=".25"/>
      <stop offset=".63" stop-color="#0c1236" stop-opacity=".50"/>
      <stop offset="1" stop-color="#566cfe" stop-opacity=".44"/>
    </linearGradient>
    <linearGradient id="side" x1="6%" y1="79%" x2="96%" y2="22%">
      <stop stop-color="#7cd4ff" stop-opacity=".44"/>
      <stop offset=".26" stop-color="#3063cf" stop-opacity=".57"/>
      <stop offset=".76" stop-color="#151a55" stop-opacity=".36"/>
      <stop offset="1" stop-color="#9a9dff" stop-opacity=".38"/>
    </linearGradient>
    <linearGradient id="bevel" x1="2%" y1="9%" x2="90%" y2="100%">
      <stop stop-color="#f2fbff"/>
      <stop offset=".30" stop-color="#b8d7ff" stop-opacity=".91"/>
      <stop offset=".59" stop-color="#9cafff" stop-opacity=".24"/>
      <stop offset="1" stop-color="#b5ecff" stop-opacity=".75"/>
    </linearGradient>
    <linearGradient id="shine" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop stop-color="#f2fcff" stop-opacity=".77"/>
      <stop offset=".53" stop-color="#c1dfff" stop-opacity=".22"/>
      <stop offset="1" stop-color="#9e9dff" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="light">
      <stop stop-color="#9cdfff" stop-opacity=".38"/>
      <stop offset=".32" stop-color="#496dff" stop-opacity=".25"/>
      <stop offset="1" stop-color="#4647ff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="shaft">
      <stop stop-color="#a9deff" stop-opacity=".43"/>
      <stop offset=".59" stop-color="#456cff" stop-opacity=".24"/>
      <stop offset="1" stop-color="#345aff" stop-opacity="0"/>
    </linearGradient>
    <g id="glass" stroke-linejoin="round">
      <path d="M0 22 41 6 77 24v41L36 83 0 63Z" fill="currentColor" fill-opacity=".10"/>
      <path d="M41 6v40L0 63m41-17 36 19" fill="none" stroke="currentColor" stroke-opacity=".38"/>
      <path d="M0 22 41 6 77 24 36 42Z" fill="url(#top)"/>
      <path d="M0 22 36 42v41L0 63Z" fill="url(#front)"/>
      <path d="M36 42 77 24v41L36 83Z" fill="url(#side)"/>
      <path d="M2 23 41 8l32 16-37 16Z" fill="url(#shine)" opacity=".37"/>
      <path d="M2 26 34 44v11L2 38Zm36 18 37-17v9L38 53Z" fill="url(#shine)" opacity=".50"/>
      <path d="M2 55 34 72v8L2 62Zm36 19 37-16v5L38 80Z" fill="currentColor" opacity=".19"/>
      <path d="M0 22 41 6 77 24v41L36 83 0 63Zm0 0 36 20 41-18M36 42v41" fill="none" stroke="url(#bevel)" stroke-width="1.15"/>
      <path d="M3 28v33l30 17m7-34 34-15v34L40 78" fill="none" stroke="currentColor" stroke-width=".6" stroke-opacity=".53"/>
      <path d="m1 22 18-7m17 27 17-8m23-9v12" fill="none" stroke="#edfcff" stroke-width="1.4" stroke-linecap="round" opacity=".90"/>
    </g>
  </defs>
  <ellipse cx="273" cy="118" rx="151" ry="38" fill="url(#light)"/>
  <g fill="url(#shaft)">
    <path d="m220 108 197-62 6 9-200 56Z"/>
    <path d="m219 110 112-98 8 7-116 93Z" opacity=".56"/>
    <path d="m218 110-60-72 7-6 57 76Z" opacity=".48"/>
  </g>
  <use href="#glass" color="#9d9aff" transform="translate(108 37) rotate(-34) scale(.27)" opacity=".45"/>
  <use href="#glass" color="#8ad4ff" transform="translate(178 13) rotate(27) scale(.55 .53)" opacity=".73"/>
  <use href="#glass" color="#858bff" transform="translate(356 25) rotate(-27) scale(.31 .87)" opacity=".64"/>
  <use href="#glass" color="#a6e9ff" transform="translate(324 62) rotate(31) scale(.82 .76)" opacity=".91"/>
  <use href="#glass" color="#8cdcff" transform="translate(137 100) rotate(-42) scale(.43 1.39)" opacity=".81"/>
  <use href="#glass" color="#a4bbff" transform="translate(226 16) rotate(21) scale(1.02 .96)"/>
  <use href="#glass" color="#59d3ff" transform="translate(268 87) rotate(-26) scale(.44 1.22)" opacity=".94"/>
  <use href="#glass" color="#c0b1ff" transform="translate(411 106) rotate(38) scale(.25 .36)" opacity=".62"/>
  <circle cx="221" cy="110" r="13" fill="url(#light)"/>
  <circle cx="221" cy="110" r="1.6" fill="#d9f6ff" opacity=".87"/>
</svg>`)}")`;
