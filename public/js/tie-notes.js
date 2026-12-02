export function tieNotes(r, c, bySlug) {
  return r.allEqual
    ? [r.growthChosen ? c.tieAllEqualChosen : c.tieAllEqual]
    : [
        r.growthTied ? (r.growthChosen ? c.tieGrowthChosen : c.tieLegacyGrowth) : '',
        r.foundationTied ? c.tieFoundation.replace('{pillars}', r.foundationPeers.map((slug) => bySlug[slug].name).join(', ')) : '',
      ].filter(Boolean);
}
