// Decorative shop elevation and three one-shot illustrations. No external requests.
export const storefront = `<svg class="storefront" viewBox="0 0 278 154" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" aria-hidden="true">
  <defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0L5 5" stroke="#8ccaff" stroke-width=".55"/></pattern></defs>
  <g opacity=".45"><circle cx="154" cy="97" r="88" stroke-dasharray="3 4"/><circle cx="154" cy="97" r="78"/><path d="M4 123h265M19 135h245M30 79H5m26 7H15m200-63h41m-19 5h21M21 49h28m-18-5h23"/></g>
  <path fill="#123b6a" d="M72 55v74h138V55z"/>
  <path fill="#1d548b" d="M67 43h148v24H67zM72 67h138l13 22H59z"/>
  <path d="M64 42h154v-5H64zM74 63h134M81 46v14m120-14v14M72 89v40h138V89M65 129h152v6H65z"/>
  <g stroke="#ffce76" stroke-width="2.5"><path d="M127 49l6 10 6-10m14 0h-10v10h10m-10-5h8M105 54h13m44 0h13"/></g>
  <path fill="url(#hatch)" d="M80 96h35v29H80zM166 96h36v29h-36z"/>
  <path d="M122 129V96h37v33m-18-33v33m-17-24h33M82 117h31m55 0h33m-100-20v20m83-20v20"/>
  <g fill="#113660"><path d="M59 89h164v2q-8 9-16 0-8 9-16 0-8 9-16 0-8 9-16 0-8 9-16 0-8 9-16 0-8 9-16 0-8 9-16 0-8 9-16 0-8 9-20 0Z"/></g>
  <path stroke="#ffce76" d="M86 68l-9 20m22-20-6 20m20-20-4 20m18-20-2 20m16-20v20m15-20 2 20m12-20 5 20m9-20 7 20m6-20 10 20"/>
  <path d="M18 126h42v9H18zm0 0a4.5 4.5 0 1 0 .01 0m10-9h32v9H28zm0 0a4.5 4.5 0 1 0 .01 0m9-9h23v9H37zm0 0a4.5 4.5 0 1 0 .01 0M228 135v-32q0-7 6-8v-4h14v4q6 1 6 8v32zm0-29h26m-26 6h26m-26 7h26m-26 7h26"/>
  <path stroke="#ffce76" stroke-linecap="round" d="M19 61v10m-5-5h10m217-15v14m-7-7h14M16 141h222m6 0h20"/>
</svg>`;

const art = [
  `<g class="art-sheet">
    <path d="M35 9h42v52H35z" fill="white" transform="rotate(8 56 35)"/>
    <rect x="28" y="9" width="42" height="54" rx="6" fill="white"/>
    <rect x="39" y="5" width="20" height="9" rx="3" fill="#ffc667"/>
    <path d="M48 26h14M48 38h14M48 50h10" stroke="#85a7d4"/>
    <g class="ticks" stroke="#147960" stroke-width="2.7"><path d="m35 25 3 3 5-6"/><path d="m35 37 3 3 5-6"/><path d="m35 49 3 3 5-6"/></g>
   </g>`,
  `<g class="van">
    <path d="M7 33h11M4 41h10M9 49h9" stroke="#6892c6"/>
    <path d="M24 15h39v37H24z" fill="#fff"/><path d="M63 25h13l11 15v12H63z" fill="#ffc667"/>
    <path d="M68 30h8l6 10H68z" fill="#eff9ff"/><path d="M20 52h71v5H20z" fill="#93bffb"/>
    <path d="m36 33 6 5 10-11" stroke="#17795f" stroke-width="3"/>
    <g fill="#173863"><circle cx="34" cy="57" r="7"/><circle cx="75" cy="57" r="7"/></g>
    <path d="M33 57h2m39 0h2" stroke="white" stroke-width="4"/>
  </g>`,
  `<g>
    <rect x="18" y="36" width="62" height="24" rx="6" fill="#93bffb"/>
    <path d="M24 44h49"/>
    <g class="art-sheet"><path d="M29 44V8l5 4 5-4 5 4 5-4 5 4 5-4 5 4 5-4v36Z" fill="white"/>
    <path d="M37 22h23M37 29h18m-18 7h11" stroke="#85a7d4"/></g>
    <circle class="seal" cx="72" cy="48" r="16" fill="#107558" stroke="#fff" stroke-width="3"/>
    <path class="draw" d="m65 48 5 5 9-11" stroke="#fff" stroke-width="3"/>
  </g>`
];
export function illustration(stage) {
  return `<svg class="illustration" viewBox="0 0 100 74" fill="none" stroke="#163f74" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <ellipse cx="50" cy="65" rx="38" ry="4" stroke="none" fill="#dce9fa"/>
    ${art[stage]}
    <path class="spark" d="M87 9v10m-5-5h10M13 18v6m-3-3h6" stroke="#da8c16"/>
  </svg>`;
}

