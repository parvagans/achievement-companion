// Keep Steam's tab strip, media, native layout and focus targets intact.
const root = '[data-ac-game-page-style="n64"]';
export const n64GamePageCss = `
${root} {
  --ac-shell: linear-gradient(147deg,#43464b 0%,#303237 44%,#232529 100%);
  --ac-stripe: linear-gradient(90deg,#4076d6 25%,#22ad55 25% 50%,#f3c53a 50% 75%,#db4136 75%);
}
${root} :is([data-achievement-companion-ra-activity], .ac-native-up-next,
  [data-ac-game-page-rail], [data-achievement-companion-native-community], .ac-info-panel) {
  background: var(--ac-stripe) no-repeat right 16px top 0 / 64px 3px, #14161c45 !important;
  border-radius: 15px 15px 6px 6px;
  box-shadow: inset 0 1px #ffffff26 !important;
  outline: 1px solid #83889088;
  outline-offset: -1px;
  color: #f5f6fa;
}
${root} :is([data-achievement-companion-ra-activity], [data-ac-game-page-rail], .ac-native-up-next) {
  padding-block: 12px;
}
${root} [data-ac-game-page-rail] h2 { padding-inline: 10px; box-sizing: border-box; }
${root} [data-achievement-companion-native-community] {
  padding-inline: 12px;
  box-sizing: border-box;
}
${root} :is(.ac-native-up-next,[data-achievement-companion-ra-activity]) {
  margin-block-start: calc(16px + var(--ac-tabs-overlap, 0px));
}
${root} [data-ac-game-page-rail] { margin-block-start: calc(8px + var(--ac-tabs-overlap, 0px)); }
${root} .ac-game-info { padding-top: calc(8px + var(--ac-tabs-overlap, 0px)); }
${root} [data-achievement-companion-native-community] {
  margin-block-start: calc(8px + var(--ac-tabs-overlap, 0px)) !important;
}
${root} [role="tabpanel"] {
  /* Paint the viewport behind short panels and keep it fixed as rows scroll. */
  background: var(--ac-shell) no-repeat 0 0 / 100% 100% scroll !important;
  scroll-padding-block-start: var(--ac-tabs-clearance, 0px);
}
${root} .ac-native-up-next__copy {
  text-align: start;
}
${root} .ac-native-up-next { padding-inline: 12px; box-sizing: border-box; }
${root} .ac-native-up-next__item, ${root} .ac-info-facts > div {
  background: #191b2099;
  box-shadow: inset 0 1px 3px #0007, 0 1px #ffffff25;
  border-radius: 5px;
}
${root} .ac-info-facts > div { padding: 6px 8px; min-width: 0; }
${root} .ac-native-up-next__bar { background: #121316; box-shadow: 0 1px #fff3; }
${root} .ac-native-up-next__bar-fill, ${root} [data-ac-game-page-rail] [role="progressbar"] > div:first-child {
  background: repeating-linear-gradient(90deg, transparent 0 22px, #13250d66 22px 23px),
    linear-gradient(#b3fa85,#6bc54b) !important;
}
${root} :is(.ac-info-panel,.ac-native-up-next) h2 { color: #fafafa; text-shadow: 0 2px #111; }
${root} :is(.ac-info-panel dt,.ac-info-credit,.ac-native-up-next__meta) { color: #c4cfdf; }
${root} :is([data-achievement-companion-ra-activity], .ac-native-up-next, [data-ac-game-page-rail],
  [data-achievement-companion-native-community], .ac-game-info) .gpfocus {
  outline: 2px solid #a6cbff !important;
  outline-offset: -2px;
  box-shadow: inset 0 0 12px #579af455 !important;
}
`;
