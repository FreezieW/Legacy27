// Keep the verified V39 archive untouched; repair only the swallowed constructor code.
export function repairMatchStart(source) {
  const broken = '// Individual chemistry is already applied to the player stats by the squad system.this.formSpots';
  const fixed = '/* Individual chemistry is already applied to the player stats by the squad system. */this.formSpots';
  if (source.split(broken).length !== 2) throw new Error('V39 match-start patch: expected exactly one original marker');
  return source.replace(broken, fixed);
}
