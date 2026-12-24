import {makeTeamDraftRounds,teamFixtureFromDoc,lineupIssue,validTeamSettings,defaultTeamSettings,type TeamFixtureDraft} from './team-fixtures';
import {rankedDraw,sourceRound,type Plan} from './fixtures';

export function doublesPlan(fixture:TeamFixtureDraft):Plan{
  if(fixture.participantType!=='Doubles'||lineupIssue(fixture.rosters,'Doubles'))throw Error('Invalid pairs');
  const order=fixture.rosters.map(r=>r.rosterId);
  const rounds=makeTeamDraftRounds(fixture.format,fixture.rosters,fixture.groups,fixture.qualifiers,fixture.third,fixture.rules).map(stage=>({...stage.r,doubles:true,...(stage.upcoming?{order:order.slice(),vacant:order.map((_,i)=>i)}:{order:order.slice()})}));
  return {name:fixture.name,details:fixture.details??'',boards:fixture.boards,guests:Object.fromEntries(fixture.rosters.map(r=>[r.rosterId,r.name])),lineups:Object.fromEntries(fixture.rosters.map(r=>[r.rosterId,r.members.map(m=>m.name)])),excluded:[],season:fixture.season??[],rounds};
}
// Explicit activation of a saved draft or previous schedule-only doubles event.
// Never overwrite live scoring or completed round documents.
export async function activateDoublesScoring(db:FirebaseFirestore.Firestore,id:string,actor:string,revision:number,password?:{salt:string;hash:string;sealed:string}){
  if(!/^[a-f0-9]{64}$/.test(id)||!Number.isSafeInteger(revision))return 'Check the fixture.';
  const ref=db.doc('events/'+id),round=ref.collection('rounds').doc('0');
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref),draft=teamFixtureFromDoc(doc);
    if(!draft||draft.participantType!=='Doubles'||draft.revision!==revision||doc.get('plan')||doc.get('secret'))return 'This fixture changed. Reload before starting.';
    const settings={...defaultTeamSettings(draft.format,draft.rosters,draft.boards),groups:draft.groups,qualifiers:draft.qualifiers,third:draft.third,rules:draft.rules};
    if(!validTeamSettings(settings)||lineupIssue(draft.rosters,'Doubles'))return 'Check pair lineups and settings.';
    const secret=password??doc.get('teamBoardSecret');
    if(!secret?.salt||!secret.hash||!secret.sealed)return 'Set a board password first.';
    if((await tx.get(round)).exists)return 'A scoring round already exists. Reload the fixture.';
    const plan=doublesPlan(draft);
    tx.create(round,{started:draft.scheduleStartedAt??Date.now(),results:{},claims:{},manual:{}});
    tx.update(ref,{plan,secret,active:0,status:'Live',published:doc.get('publicHidden')!==true,revision:revision+1,updatedBy:actor});
    return '';
  });
}

export async function startDoublesRound(db:FirebaseFirestore.Firestore,id:string,actor:string,revision:number,index:number){
  if(!/^[a-f0-9]{64}$/.test(id)||!Number.isSafeInteger(revision)||!Number.isInteger(index)||index<1)return 'Check the round.';
  const ref=db.doc('events/'+id);
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref),plan=doc.get('plan') as Plan|undefined;
    if(!doc.exists||doc.get('deleting')||doc.get('participantType')!=='Doubles'||doc.get('revision')!==revision||doc.get('active')!==-1||!plan?.lineups||!plan.rounds[index]||doc.get('status')!=='Round complete'||!doc.get('secret'))return 'Finish the active round first.';
    const row=ref.collection('rounds').doc(String(index)),source=sourceRound(plan.rounds,index);
    if(source<0)return 'No qualifying round.';
    const [prior,target]=await tx.getAll(ref.collection('rounds').doc(String(source)),row);
    if(!prior.get('finished')||target.exists)return 'Complete the round robin first.';
    const draw=plan.rounds[index],ranked=rankedDraw(plan.rounds[source],prior.get('results')||{},draw.order);
    if(ranked.length<draw.count)return 'Not enough eligible pairs for the knockout.';
    draw.order=[...ranked,...draw.order.filter(id=>!ranked.includes(id))];delete draw.vacant;
    tx.create(row,{started:Date.now(),results:{},claims:{},manual:{}});
    tx.update(ref,{plan,active:index,status:'Live',published:doc.get('publicHidden')!==true,revision:revision+1,updatedBy:actor});
    return '';
  });
}
