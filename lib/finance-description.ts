const abbreviations=new Set(['mr','mrs','ms','dr','prof','sr','jr','st','vs','etc','no','ref','inv','dept','approx','inc','ltd','pte','pty','e.g','i.e','a.m','p.m']);
const codePrefixes=new Set(['ref','inv','po','vat','url','id','sku','uuid','iban','bic','otp','pin','eft']);
const wordPattern=/^([\x22\x27\u2018\u201c(\[{]*)([\p{L}\p{M}]+(?:[\x27\u2019][\p{L}\p{M}]+)*)([.!?,;:\x22\x27\u2019\u201d)\]}]*)$/u;
const plainWord=/^[\p{L}\p{M}]+(?:[\x27\u2019][\p{L}\p{M}]+)*$/u;
function sentenceEnds(token:string){
  const clean=token.replace(/[\x22\x27\u2019\u201d)\]}]+$/u,'').replace(/^[\x22\x27\u2018\u201c(\[{]+/u,'');
  if(/[?!]$/u.test(clean))return plainWord.test(clean.slice(0,-1));
  if(!clean.endsWith('.'))return false;
  const body=clean.slice(0,-1);
  return body.length>1&&plainWord.test(body)&&!abbreviations.has(body.toLowerCase());
}

// Capitalize ordinary sentence starts only, preserving every other character.
// Tokens with URLs, email addresses, digits, internal punctuation, or deliberate
// mixed case are left intact. Ambiguous abbreviations are not sentence breaks.
export function capitalizeFinanceDescription(text:string):string{
  let pending=true,previousEnd=0,previous='';
  return text.replace(/\S+/gu,(token:string,offset:number)=>{
    const gap=text.slice(previousEnd,offset);
    if(/\r|\n/u.test(gap)||previous&&sentenceEnds(previous))pending=true;
    previous=token;previousEnd=offset+token.length;
    if(!pending)return token;
    if(!/\p{L}/u.test(token))return token;
    pending=false;
    const match=wordPattern.exec(token);
    if(!match)return token;
    const [,prefix,word,suffix]=match;
    if(/\p{Lu}/u.test(word)||suffix.startsWith(':')&&codePrefixes.has(word.toLowerCase()))return token;
    const first=Array.from(word)[0],upper=first.toUpperCase();
    if(first===upper||upper.length!==first.length)return token;
    return prefix+upper+word.slice(first.length)+suffix;
  });
}
