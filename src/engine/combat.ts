/** 單組交鋒，輸入修正後的數值。僅處理能承受污染的卡。 */
export function clash(attack: number, defense: number | null) {
  const attackerPollution = Number(defense !== null && attack <= defense)
  const defenderPollution = Number(defense !== null && attack >= defense)
  const damage = Math.max(0, attack - (defense ?? 0))
  return {
    attackerPollution, defenderPollution, damage,
    attackerLoss: attackerPollution,
    defenderLoss: defenderPollution + damage,
  }
}
