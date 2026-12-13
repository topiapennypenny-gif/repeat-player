// Tidies what was read from a picture PDF: fixes leftovers, sets junk aside, marks what to check.
const STOP=new Set('a an the of to in on at by for and or but is are am was were be been it its he she they we you his her their this that with as from'.split(' '));
const BADGE=/^(?:\(?[명동형부전접대등통]\)?\s+)+/; // part-of-speech icons read as letters
const hangul=s=>(s.match(/[가-힣]/g)||[]).length;

export function tidy(ko){
  return ko.replace(BADGE,'').replace(/\s*\(([^명동형부전접대)])\)\s*(?=[가-힣])/g,'$1')
    .replace(/[|_=~^<>{}\\]+/g,v=>v==='~'?v:' ').replace(/\s+([,.)])/g,'$1').replace(/\s+/g,' ').replace(/^[\s,.·:;\-]+|[\s,·:;\-]+$/g,'');
}
// dict: Set of English words, or null when it could not be loaded
export function cleanWords(words, dict){
  const kept=[], removed=[], korean=words.filter(w=>hangul(w.ko)).length>words.length/2;
  const known=s=>!dict||s.toLowerCase().split(/[\s\-]+/).every(p=>p.length<2||dict.has(p.replace(/['’]s$/,'').replace(/[^a-z]/g,'')));
  for(const w of words){
    w.ko=tidy(w.ko);
    const word=w.word, real=known(word), odd=/[a-z][A-Z]/.test(word)||/^[A-Z]{2,4}$/.test(word);
    if(STOP.has(word.toLowerCase())||(!real&&(word.length<=3||odd))||(korean&&!hangul(w.ko)&&(!dict||!real))){removed.push(w);continue}
    if(korean&&!hangul(w.ko)) w.ko='';
    delete w.check;
    if(!real) w.check='철자';
    else if(korean&&hangul(w.ko)<2) w.check='뜻';
    kept.push(w);
  }
  return {words:kept,removed};
}
