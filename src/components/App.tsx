import { useState } from 'react'
import cards from '../data/cards.json'
import { preview } from '../engine/preview'

export function App() {
  const [attack, setAttack] = useState(7)
  const [defense, setDefense] = useState(1)
  const a = cards[attack]
  const d = cards[defense]
  const result = preview(a, d)
  const options = cards.map((card, i) =>
    <option key={card.name} value={i}>{card.name}</option>)
  return <main>
    <header>UNNAMEABLE　 /　 RULES 0.4</header>
    <h1>精神交鋒</h1>
    <p>選擇雙方卡牌，預覽單組交鋒結果。卡牌起始污染為 0，未套用代償與反應。</p>
    <section aria-live="polite">
      <article>
        <label>進攻方<select value={attack} onChange={e => setAttack(+e.target.value)}>{options}</select></label>
        <strong>◆ 侵蝕　{a.attack}</strong>
        <p>污染 +{result.attackerPollution}</p>
        SIN 損失　{result.attackerLoss}
      </article>
      <article>
        <label>防守方<select value={defense} onChange={e => setDefense(+e.target.value)}>
          <option value={-1}>無人安定</option>{options}
        </select></label>
        <strong>◇ 安定　{d?.defense ?? '—'}</strong>
        <p>污染 +{result.defenderPollution}　{d ? '差額' : '直擊'} {result.damage}</p>
        SIN 損失　{result.defenderLoss}
      </article>
    </section>
  </main>
}
