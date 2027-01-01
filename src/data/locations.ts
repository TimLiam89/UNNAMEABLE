export const clueGoal=12
export const ritualGoal=3
export const revealCost=2
export const locations=[
  {name:'密斯卡塔尼克大學',icon:'▤',need:2,clues:1,cost:0,effect:'抽 1 張'},
  {name:'印斯茅斯港口',icon:'⚓',need:2,clues:3,cost:2,effect:'失去 2 SIN'},
  {name:'阿卡姆精神病院',icon:'✚',need:1,clues:1,cost:0,effect:'恢復 2 SIN'},
  {name:'沉沒教堂',icon:'♆',need:1,clues:1,cost:0,effect:'搜尋首張儀式'},
  {name:'拉萊耶遺跡',icon:'◈',need:3,clues:3,cost:1,effect:'失去 1 SIN'},
  {name:'市立檔案館',icon:'✧',need:2,clues:2,cost:0,effect:'調查者淨化 1'}
] as const
export type Site=typeof locations[number]

