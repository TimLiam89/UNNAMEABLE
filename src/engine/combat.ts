/** 單組交鋒，輸入修正後的數值。僅處理能承受污染的卡。 */
export function clash(attack: number, defense: number | null, fullIntercept=false) {
  const attackerPollution = Number(defense !== null && attack <= defense)
  const defenderPollution = Number(defense !== null && attack >= defense)
  const damage = fullIntercept && defense!==null ? 0 : Math.max(0, attack - (defense ?? 0))
  return {
    attackerPollution, defenderPollution, damage,
    attackerLoss: fullIntercept ? 0 : attackerPollution,
    defenderLoss: fullIntercept ? damage : defenderPollution + damage,
  }
}
