// Visibility is independent of the competition lifecycle and scoring history.
// Legacy live/completed singles events were public without a published flag.
export function isPublicFixture(doc:Pick<FirebaseFirestore.DocumentSnapshot,'get'>){
  if(doc.get('deleting')||doc.get('publicHidden')===true)return false;
  const status=doc.get('status');
  if(status==='Draft')return doc.get('published')===true;
  return status==='Live'||status==='Round complete';
}
export function visibilityFields(visible:boolean){return {publicHidden:!visible,published:visible}}
