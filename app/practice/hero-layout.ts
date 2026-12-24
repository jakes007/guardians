// A layout preference belongs to this browser, not the shared room.
export type PracticeScoreSide='left'|'right';
export const practiceHeroSideKey='guardians.practice.scoreSide';
export const practiceKeyboardDesktop='(min-width:960px) and (any-pointer:fine), (min-width:960px) and (pointer:none)';
export function readPracticeScoreSide(storage:Pick<Storage,'getItem'>):PracticeScoreSide|null{
  try{const value=storage.getItem(practiceHeroSideKey);return value==='left'||value==='right'?value:null}catch{return null}
}
export function swapPracticeScoreSide(side:PracticeScoreSide|null,keyboardDesktop:boolean):PracticeScoreSide{
  return (side??(keyboardDesktop?'right':'left'))==='right'?'left':'right';
}
export function savePracticeScoreSide(storage:Pick<Storage,'setItem'>,side:PracticeScoreSide){
  try{storage.setItem(practiceHeroSideKey,side)}catch{/* Layout still changes when storage is unavailable. */}
}
