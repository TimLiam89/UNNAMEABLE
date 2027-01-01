import type {Unit} from '../engine/state'

export const faces=[
  {base:'報社記者',name:'末日預言者',attack:2,defense:3,mind:2,text:'清醒時獲得 1 線索，自己失去 1 SIN。'},
  {base:'老練的警探',name:'偏執警探',attack:5,defense:0,mind:2,text:'能侵蝕時必須出擊，宣告時自己失去 1 SIN。'},
  {base:'精神科醫師',name:'瘋狂解剖師',attack:3,defense:3,mind:2,text:'清醒時淨化其他己方單位各 1 污染，自己失去 1 SIN。'},
  {base:'大學教授',name:'星骸教授',attack:4,defense:2,mind:2,text:'清醒時額外抽 1 張，自己失去 1 SIN。'},
  {base:'神祕學調查員',name:'禁忌容器',attack:4,defense:4,mind:2,text:'清醒時額外獲得 2 認知，自己失去 2 SIN。'},
  {base:'狂熱信徒',name:'焚心殉道者',attack:4,defense:1,mind:1,text:'清醒時雙方同時失去 1 SIN。'},
  {base:'深海祭司',name:'溺神司祭',attack:5,defense:2,mind:2,text:'清醒時最早的儀式若倒數大於 1，額外減 1 並失去 1 SIN。'},
  {base:'守燈人',name:'引魂燈使',attack:3,defense:3,mind:2,text:'清醒時對手失去 1 SIN，自己恢復 1 SIN（受甦醒影響）。'},
  {base:'密考學者',name:'深淵抄寫員',attack:3,defense:3,mind:2,text:'清醒時若控制儀式，獲得 1 線索及 1 認知。'},
  {base:'沉船潛水員',name:'黑潮潛獵者',attack:6,defense:2,mind:2,text:'清醒時若對手有 6 枚以上線索，對手失去 2 SIN。'}
] as const
export const reverse=new Map<string,typeof faces[number]>(faces.map(f=>[f.base,f]))
export const forced=(c:Unit)=>c.original==='老練的警探'&&!c.tapped&&!c.fresh
export function collapse(c:Unit){
  const face=c.type==='人物'&&!c.original&&reverse.get(c.name)
  if(!face)return false
  c.original=c.name
  c.name=face.name
  c.attack=face.attack
  c.defense=face.defense
  c.mind=face.mind
  c.pollution=0
  return true
}
export function warning(c:Unit){
  const face=!c.original&&c.type==='人物'&&reverse.get(c.name)
  return face?'翻面 → '+face.name:'崩潰入院'
}
