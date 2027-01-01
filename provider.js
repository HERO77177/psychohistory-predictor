// Who does the reading. Inside Claude the app uses Claude. In a downloaded or self-hosted copy the visitor connects a key of their own.
// Keys go only to the chosen provider. Nothing is sent to the app's author.
const AI=(()=>{
const G='https://generativelanguage.googleapis.com/v1beta',WIKI='https://en.wikipedia.org',WIKIAR='https://ar.wikipedia.org',AR=t=>/[\u0600-\u06FF]/.test(t),NEWS='https://api.gdeltproject.org';
const P={
 free:{n:'Free (no key needed)',model:'free',get:'',free:true,
  note:L('Answers come from a free shared model. It manages about one question every 45 seconds and can be busy. For unlimited use, add your own key below.','الإجابات من نموذج مجاني مشترك. يتحمل سؤالاً كل 45 ثانية تقريباً وقد يكون مشغولاً. للاستخدام غير المحدود أضف مفتاحك بالأسفل.'),
  models:()=>['/api/health',{}],list:()=>['free'],
  req:(a,t)=>['/api/chat',{},{messages:[{role:'user',content:t}],stream:false}],
  read:j=>{const c=j&&j.choices&&j.choices[0],x=c&&c.message&&c.message.content;if(!x)throw{code:'empty_completion'};return x}},

 groq:{n:'Groq',model:'',get:'https://console.groq.com/keys',note:L('Free key, no card needed.','مفتاح مجاني بدون بطاقة.'),
  models:k=>['https://api.groq.com/openai/v1/models',{Authorization:'Bearer '+k}],list:j=>(j.data||[]).map(m=>m.id),
  req:(a,t)=>['https://api.groq.com/openai/v1/chat/completions',{Authorization:'Bearer '+a.key},{model:a.model,messages:[{role:'user',content:t}],stream:false}],
  read:j=>{const c=j&&j.choices&&j.choices[0],x=c&&c.message&&c.message.content;if(!x)throw{code:'empty_completion'};return x}},
 mistral:{n:'Mistral',model:'',get:'https://console.mistral.ai/api-keys',note:L('Free tier key.','مفتاح بالخطة المجانية.'),
  models:k=>['https://api.mistral.ai/v1/models',{Authorization:'Bearer '+k}],list:j=>(j.data||[]).map(m=>m.id),
  req:(a,t)=>['https://api.mistral.ai/v1/chat/completions',{Authorization:'Bearer '+a.key},{model:a.model,messages:[{role:'user',content:t}],stream:false}],
  read:j=>{const c=j&&j.choices&&j.choices[0],x=c&&c.message&&c.message.content;if(!x)throw{code:'empty_completion'};return x}},
 together:{n:'Together AI',model:'',get:'https://api.together.ai/settings/api-keys',note:L('Free credit on sign-up.','رصيد مجاني عند التسجيل.'),
  models:k=>['https://api.together.ai/v1/models',{Authorization:'Bearer '+k}],list:j=>(j.data||[]).map(m=>m.id),
  req:(a,t)=>['https://api.together.ai/v1/chat/completions',{Authorization:'Bearer '+a.key},{model:a.model,messages:[{role:'user',content:t}],stream:false}],
  read:j=>{const c=j&&j.choices&&j.choices[0],x=c&&c.message&&c.message.content;if(!x)throw{code:'empty_completion'};return x}},
 openrouter:{n:'OpenRouter',model:'',get:'https://openrouter.ai/keys',note:L('Free models end in :free.','النماذج المجانية تنتهي بـ :free.'),
  models:k=>['https://openrouter.ai/api/v1/models',{Authorization:'Bearer '+k}],list:j=>(j.data||[]).map(m=>m.id),
  req:(a,t)=>['https://openrouter.ai/api/v1/chat/completions',{Authorization:'Bearer '+a.key},{model:a.model,messages:[{role:'user',content:t}],stream:false}],
  read:j=>{const c=j&&j.choices&&j.choices[0],x=c&&c.message&&c.message.content;if(!x)throw{code:'empty_completion'};return x}},
 custom:{n:'Other (OpenAI-compatible)',model:'',get:'',custom:true,note:L('Paste the base URL, such as https://host/v1.','الصق عنوان الأساس مثل https://host/v1.'),
  base:a=>(a.base||'').replace(/\/$/,''),
  models:k=>[(a.base||'').replace(/\/$/,'')+'/models',{Authorization:'Bearer '+k}],list:j=>(j.data||[]).map(m=>m.id),
  req:(a,t)=>[(a.base||'').replace(/\/$/,'')+'/chat/completions',{Authorization:'Bearer '+a.key},{model:a.model,messages:[{role:'user',content:t}],stream:false}],
  read:j=>{const c=j&&j.choices&&j.choices[0],x=c&&c.message&&c.message.content;if(!x)throw{code:'empty_completion'};return x}},
 gemini:{n:'Google Gemini',model:'gemini-3.5-flash-lite',get:'https://aistudio.google.com/apikey',note:L('A key is free and needs no card. Flash-Lite allows far more free questions a day than the larger models. On the free plan Google may use what you type to improve its products.','المفتاح مجاني ولا يحتاج إلى بطاقة. نموذج Flash-Lite يسمح بأسئلة مجانية يومية أكثر بكثير من النماذج الأكبر. في الخطة المجانية قد تستخدم Google ما تكتبه لتحسين منتجاتها.'),
  own:L('Use Google Search for the research (needs a key with billing turned on)','استخدم بحث Google في جمع الأدلة (يحتاج إلى مفتاح مفعّل عليه الدفع)'),
  models:k=>[G+'/models?pageSize=200',{'x-goog-api-key':k}],list:j=>(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/','')),
  req:(a,t,web)=>[`${G}/models/${encodeURIComponent(a.model)}:generateContent`,{'x-goog-api-key':a.key},{contents:[{role:'user',parts:[{text:t}]}],...(web?{tools:[{google_search:{}}]}:{generationConfig:{responseMimeType:'application/json'}})}],
  read:j=>{const c=j.candidates?.[0];if(j.promptFeedback?.blockReason||['SAFETY','PROHIBITED_CONTENT'].includes(c?.finishReason))throw{code:'refused'};const s=c?.groundingMetadata?.searchEntryPoint?.renderedContent;if(s)sug.push(s);return(c?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('')}},
 anthropic:{n:'Anthropic Claude',model:'claude-sonnet-5-6',get:'https://platform.claude.com/settings/keys',note:L('A paid key. Web search is included and billed to your account.','مفتاح مدفوع. البحث في الويب متاح ويُحسب على حسابك.'),search:true,
  models:k=>['https://api.anthropic.com/v1/models?limit=50',{'x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}],list:j=>(j.data||[]).map(m=>m.id),
  req:(a,t,web)=>['https://api.anthropic.com/v1/messages',{'x-api-key':a.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},{model:a.model,max_tokens:8000,messages:[{role:'user',content:t}],...(web?{tools:[{type:'web_search_20250305',name:'web_search',max_uses:5}]}:{})}],
  read:j=>{if(j.stop_reason=='refusal')throw{code:'refused'};return(j.content||[]).filter(b=>b.type=='text').map(b=>b.text).join('')}},
 openai:{n:'OpenAI',model:'',get:'https://platform.openai.com/api-keys',note:L('A paid key. Press “Check the key” to choose from the models your account offers. Web search is billed to your account.','مفتاح مدفوع. اضغط «تحقق من المفتاح» لاختيار نموذج من المتاح في حسابك. البحث في الويب يُحسب على حسابك.'),search:true,
  models:k=>['https://api.openai.com/v1/models',{Authorization:'Bearer '+k}],list:j=>(j.data||[]).map(m=>m.id).filter(i=>/^gpt-\d/.test(i)).sort().reverse(),
  req:(a,t,web)=>['https://api.openai.com/v1/responses',{Authorization:'Bearer '+a.key},{model:a.model,input:t,store:false,...(web?{tools:[{type:'web_search'}]}:{})}],
  read:j=>(j.output||[]).flatMap(o=>o.content||[]).map(c=>{if(c.type=='refusal')throw{code:'refused'};return c.text||''}).join('')},
 ollama:{n:'Ollama',model:'',get:'https://ollama.com/download',note:L('Runs on your own computer: free and private. No key is needed. Start it with OLLAMA_ORIGINS=* so that this page may call it.','يعمل على جهازك: مجاني وخاص. لا يحتاج إلى مفتاح. شغّله مع OLLAMA_ORIGINS=* ليسمح لهذه الصفحة باستدعائه.'),nokey:true,
  models:()=>['http://localhost:11434/api/tags',{}],list:j=>(j.models||[]).map(m=>m.name),
  req:(a,t)=>['http://localhost:11434/api/chat',{},{model:a.model,stream:false,format:'json',messages:[{role:'user',content:t}]}],read:j=>j.message?.content||''}};
// Which model to use for text. Google and OpenRouter list image, speech and
// live models beside the chat models, and several of them contain the words a
// "flash" or "lite" search looks for. Sending one of those a text request is
// what makes the provider answer with a bare 400, so they are filtered out
// before anything is tried.
const NOT_TEXT=/(^|[/-])(image|img|tts|audio|speech|voice|live|realtime|transcri\w*|embed\w*|imagen|veo|sora|whisper|moderation|rerank|guard|banana|nano-banana)([/-]|$)/i;
const TEXTY=/flash|lite|mini|small|instant|chat|instruct|turbo|haiku|sonnet|opus|gpt-|gemma|\d+b/i;
function choose(pn,list){
 const ok=list.filter(m=>typeof m=='string'&&m&&!NOT_TEXT.test(m)),pool=ok.length?ok:list;
 if(pn=='openrouter'){const free=pool.filter(m=>/:free$/.test(m));if(free.length)return free.find(m=>TEXTY.test(m))||free[0]}
 const own=P[pn]&&P[pn].model;
 if(own&&pool.includes(own))return own;
 return pool.find(m=>TEXTY.test(m))||pool[0];
}
// The provider's own words, so a failure can be diagnosed instead of guessed.
const hesc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fail=e=>{const t=ERR[e&&e.code]||ERR.provider;const d=e&&e.msg?' ('+hesc([e.status,e.msg].filter(Boolean).join(' ').slice(0,240))+')':'';return t+d};

// The free shared model. No key of ours is involved: the app calls our own
// /api/chat function first, then Pollinations directly from the browser.
// One visitor gets a small daily allowance, and if both are busy the app
// falls back to its keyless mode.
const FREE_URLS=['/api/chat','https://text.pollinations.ai/v1/chat/completions'];
const FREE_CAP={day:12,min:5};
let FREE_OK=0,FREE_OFF=0,cb=null;
const KEYS='pp-ai';let a={p:'free',key:'',model:'free',own:false,via:'',base:''},src=null,sug=[],lastNews=0;
const wait=(ms,s)=>new Promise((r,x)=>{const t=setTimeout(r,ms);s?.addEventListener('abort',()=>{clearTimeout(t);x({code:'cancelled'})},{once:true})});
const VIA=/^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/;
async function http(url,h,body,signal){let r;if(VIA.test(a.via)&&!url.startsWith(WIKI)&&!url.startsWith(WIKIAR)&&!url.startsWith(NEWS))url=a.via.replace(/\/$/,'')+url.replace(/^https?:\/\/[^/]+/,'');for(let n=0;;n++){
  try{r=await fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json',...h}:h,body:body?JSON.stringify(body):undefined,signal,credentials:'omit',referrerPolicy:'no-referrer'})}catch(e){throw{code:signal?.aborted?'cancelled':'network'}}
  if(r.ok)return r.json().catch(()=>{throw{code:'invalid_json'}});
  const t=await r.text().catch(()=>''),d=+(t.match(/"retryDelay":\s*"(\d+)/)||[])[1]||+r.headers.get('retry-after')||0;
  if((r.status==429||r.status==503)&&n<2&&d<=65&&!/PerDay/i.test(t)){await wait((d||8*(n+1))*1000+500,signal);continue}
  if(r.headers.get('x-pp-pool'))throw{code:'pool',detail:t.slice(0,300)};
  let msg='';try{const j=JSON.parse(t);msg=(j&&j.error&&(j.error.message||j.error.status))||(j&&j.message)||''}catch{msg=String(t||'').replace(/<[^>]*>/g,' ')}
  msg=String(msg).replace(/\s+/g,' ').trim().slice(0,240);
  const code=r.status==401||r.status==403||/API_KEY_INVALID|API key not valid/i.test(t)?'bad_key':r.status==429?'quota':r.status==404?'bad_model':r.status==402?'payment':'provider';
  throw{code,status:r.status,msg,detail:t.slice(0,300)}}}
const parse=t=>{const i=t.indexOf('{'),j=t.lastIndexOf('}');if(i<0||j<i)throw{code:t.trim()?'invalid_json':'empty_completion'};try{return JSON.parse(t.slice(i,j+1))}catch{throw{code:'invalid_json'}}};
const call=async(t,web,signal)=>{const p=P[a.p];if(!p.free&&!p.nokey&&!a.model)throw{code:'bad_model'};return p.read(await (p.free?freeCall(t,signal):http(...p.req(a,t,web),signal)))};
// open sources: Wikipedia introductions and news headlines. Neither needs a key.
async function search(wiki,news,signal){const S=[],strs=(x,n)=>(Array.isArray(x)?x:[]).filter(s=>typeof s=='string'&&s.trim()).slice(0,n);let bad=0;
 for(const w of strs(wiki,3))try{const j=await http(`${AR(w)?WIKIAR:WIKI}/w/api.php?action=query&generator=search&gsrlimit=3&gsrsearch=${encodeURIComponent(w)}&prop=extracts%7Cinfo&exintro=1&explaintext=1&exlimit=3&inprop=url&format=json&origin=*`,{},null,signal);for(const g of Object.values(j.query?.pages||{}))if(g.extract&&!S.some(s=>s.url==g.fullurl))S.push({url:g.fullurl,title:g.title,date:String(g.touched||'').slice(0,7),text:g.extract.slice(0,1100)})}catch(e){if(e.code=='cancelled')throw e;bad++}
 for(const w of strs(news,2))try{const z=lastNews+5500-Date.now();if(z>0)await wait(z,signal);lastNews=Date.now();const j=await http(`${NEWS}/api/v2/doc/doc?query=${encodeURIComponent(w.replace(/[^\p{L}\p{N}\s'-]/gu,' ')+' sourcelang:'+(AR(w)?'arabic':'english'))}&mode=artlist&format=json&maxrecords=12&timespan=3m&sort=hybridrel`,{},null,signal);for(const n of j.articles||[])if(!S.some(s=>s.title==n.title))S.push({url:n.url,title:n.title,date:String(n.seendate||'').replace(/^(\d{4})(\d\d).*/,'$1-$2'),text:`News headline from ${n.domain}. Only the headline is available.`})}catch(e){if(e.code=='cancelled')throw e;bad++}
 if(!S.length)throw{code:bad?'network':'no_sources'};return S}
// for models that cannot search: the model picks the search words
async function gather(prompt,signal){if(src)return src;const q=(prompt.match(/"""([\s\S]*?)"""/)||[])[1]||prompt.slice(-400);
 const k=await call(`Question: """${q}"""\nTo research it, reply with only this JSON: {"wiki":["3 short encyclopedia searches in English: the place, the kind of event, and past examples of it"],"news":["2 news searches in English, 2 to 4 plain words each"]}`,false,signal).then(parse).catch(e=>{if(['invalid_json','empty_completion'].includes(e.code))return{};throw e});return src=await search(k.wiki,k.news,signal)}
async function json(t,{signal,webSearch}={}){const pr=P[a.p],own=pr.search||(a.p=='gemini'&&a.own);let S=null,q=t;
 if(webSearch&&!own){S=await (pr.free?freeSources(t,signal):gather(t,signal));q+=`\n\nYou cannot browse. Work only from the sources below. Copy each url exactly from this list, and leave out any claim these sources do not support. A headline alone is weak evidence. If they give no count of past cases, you may use a count you know well, with an empty url.\nSOURCES\n${S.map((s,i)=>`[${i+1}] ${s.title} | ${s.date} | ${s.url}\n${s.text}`).join('\n')}`}
 let x=await call(q,webSearch&&own,signal),o;try{o=parse(x)}catch(e){if(e.code!='invalid_json')throw e;o=parse(await call(`Return this as valid JSON only, with the same keys and values:\n${x.slice(0,12000)}`,false,signal))}
 if(S){const ok=new Set(S.map(s=>s.url)),fix=e=>{if(e&&typeof e=='object'&&!ok.has(e.url))e.url='';return e};if(o.base){fix(o.base);if(!o.base.url)o.base.unsourced=true}(Array.isArray(o.cases)?o.cases:[]).forEach(fix);if(Array.isArray(o.evidence)){const n=o.evidence.length;o.evidence=o.evidence.map(fix).filter(e=>e&&e.url);o.dropped=n-o.evidence.length}}
 return o}
const today=()=>new Date().toISOString().slice(0,10),thisMin=()=>new Date().toISOString().slice(0,16);
function capRead(){try{const s=JSON.parse(localStorage.getItem('pp-free')||'{}');return s&&s.d===today()?s:{d:today(),n:0,m:thisMin(),mn:0}}catch{return{d:today(),n:0,m:thisMin(),mn:0}}}
function capWrite(s){try{localStorage.setItem('pp-free',JSON.stringify(s))}catch{}}
function capLeft(){const s=capRead();return Math.max(0,FREE_CAP.day-s.n)}
function capCheck(){const s=capRead();if(s.n>=FREE_CAP.day)throw{code:'cap'};if(s.m===thisMin()&&s.mn>=FREE_CAP.min)throw{code:'cap'}}
function capUsed(){const s=capRead();s.n++;if(s.m!==thisMin()){s.m=thisMin();s.mn=0}s.mn++;capWrite(s);label()}
async function freeCall(t,signal){
 capCheck();
 const body={messages:[{role:'user',content:t}],stream:false};
 let slow=0,last='provider';
 for(let i=0;i<FREE_URLS.length;i++){
  const u=FREE_URLS[i];
  let r;
  try{r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(i?{...body,model:'openai'}:body),signal,credentials:'omit',referrerPolicy:'no-referrer'})}
  catch(e){if(signal?.aborted)throw{code:'cancelled'};last='network';continue}
  if(r.ok){capUsed();return r.json().catch(()=>{throw{code:'invalid_json'}})}
  if(r.status===429||r.status===503||r.status===402){slow=Math.max(slow,+r.headers.get('retry-after')||30);last='pool';continue}
  if(r.status===401||r.status===403){last='pool';continue}
  last='provider';
 }
 for(let n=0;n<3&&slow;n++){await wait((Math.min(slow,90)+1)*1000,signal);slow=0;
  for(let j=0;j<FREE_URLS.length;j++){try{const r=await fetch(FREE_URLS[j],{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(j?{...body,model:'openai'}:body),signal,credentials:'omit',referrerPolicy:'no-referrer'});if(r.ok){capUsed();return r.json().catch(()=>{throw{code:'invalid_json'}})}if(r.status===429||r.status===503||r.status===402)slow=Math.max(slow,+r.headers.get('retry-after')||30)}catch(e){if(signal?.aborted)throw{code:'cancelled'}}}
  if(!slow)break;

 }
 FREE_OFF=1;cb&&cb(ready());
 throw{code:last==='network'?'network':'pool'};
}
// The free model answers about once every 45 seconds, so the app spends no
// model call on choosing search words: it searches with the question's words.
async function freeSources(t,signal){
 const q=(t.match(/"{3}([\s\S]*?)"{3}/)||[])[1]||t.slice(-300);
 const wd=q.replace(/[\u2019']s\b/g,'').match(/[\p{L}\p{N}-]+/gu)||[];
 const w=[...new Set(wd.filter(x=>x.length>3))];
 return search([w.slice(0,4).join(' '),w.slice(0,2).join(' ')],[w.slice(0,3).join(' '),w.slice(0,2).join(' ')],signal);
}
async function probe(){if(FREE_OK)return;try{const r=await fetch('/api/health',{credentials:'omit'});FREE_OK=r.ok?1:-1}catch{FREE_OK=-1}
 if(FREE_OK!==1){try{const r=await fetch(FREE_URLS[1].replace('/chat/completions','/models'),{credentials:'omit'});if(r.ok)FREE_OK=1}catch{}}
 label();cb&&cb(ready())}
function api(){
 const b=document.getElementById('apib');if(!b)return;
 const m=document.createElement('div');m.id='apim';
 m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:9999;display:none;align-items:center;justify-content:center;padding:16px';
 m.innerHTML='<div style="background:#15181c;color:#eee;border:1px solid #3a3f45;border-radius:14px;padding:20px;max-width:400px;width:100%;font:14px/1.55 system-ui,sans-serif">'
  +'<h3 style="margin:0 0 10px;font-size:17px">'+L('Use your own API key','استخدم مفتاحك الخاص')+'</h3>'
  +'<p style="margin:0 0 8px;font-size:13px">'+L('The analysis runs on an AI model. A stronger model reads the evidence better and answers faster.','التحليل يعمل على نموذج ذكاء اصطناعي. النموذج الأقوى يقرأ الأدلة أفضل ويجيب أسرع.')+'</p>'
  +'<input id="apik" type="password" autocomplete="off" spellcheck="false" dir="ltr" placeholder="Paste your key here" style="width:100%;padding:10px;border-radius:8px;background:#0e1114;color:#eee;border:1px solid #3a3f45;margin:0 0 10px">'
  +'<p style="margin:0 0 4px;font-size:12px">'+L('Free key in about a minute: ','مفتاح مجاني في نحو دقيقة: ')+'<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:#e8b93a">aistudio.google.com/apikey</a></p>'
  +'<p style="margin:0 0 4px;font-size:12px;opacity:.85">'+L('Any provider works: Groq, Mistral, Claude, GPT, Grok.','أي مزوّد يعمل: Groq وMistral وClaude وGPT وGrok.')+'</p>'
  +'<p style="margin:0 0 12px;font-size:12px;opacity:.85">'+L('Stored in this browser only.','يُحفظ في هذا المتصفح فقط.')+'</p>'
  +'<p id="apist" role="status" style="font-size:12px;min-height:16px;margin:0 0 10px"></p>'
  +'<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="apis">'+L('Save','حفظ')+'</button><button type="button" id="apit">'+L('Test','اختبار')+'</button><button type="button" id="apir">'+L('Use the free key instead','استخدم المفتاح المجاني بدلاً منه')+'</button><button type="button" id="apix" style="opacity:.7">'+L('Close','إغلاق')+'</button></div></div>';
 document.body.appendChild(m);
 const q=id=>m.querySelector('#'+id);
 const open=()=>{q('apik').value=a.p==='free'?'':(a.key||'');q('apist').textContent='';m.style.display='flex';setTimeout(()=>q('apik').focus(),50)};
 const shut=()=>{m.style.display='none';label();cb&&cb(ready())};
 b.onclick=open;q('apix').onclick=shut;
 function detect(k){k=(k||'').trim();if(/^gsk_/.test(k))return'groq';if(/^sk-or-/.test(k))return'openrouter';if(/^sk-ant-/.test(k))return'anthropic';if(/^AIza/.test(k))return'gemini';if(/^sk-/.test(k))return'openai';if(/^[A-Za-z0-9]{32}$/.test(k))return'mistral';return'gemini'}
 async function check(k){const pn=detect(k),p=P[pn];const list=p.list(await http(...p.models(k)));if(!list||!list.length)throw{code:'bad_model'};const pick=choose(pn,list);const out=p.read(await http(...p.req({p:pn,key:k,model:pick},'Reply with only this JSON and nothing else: {"ok":true}',false)));return{pick,out}}
 q('apit').onclick=async()=>{const k=q('apik').value.trim();if(!k){q('apist').textContent=L('Paste a key first.','الصق مفتاحاً أولاً.');return}q('apist').textContent=L('Testing…','جارٍ الاختبار…');try{const r=await check(k);q('apist').textContent=L('Works. ','يعمل. ')+P[detect(k)].n;q('apist').dataset.pick=r.pick}catch(e){q('apist').innerHTML=L('Failed: ','فشل: ')+fail(e)}};
 q('apis').onclick=async()=>{const k=q('apik').value.trim();if(!k){q('apist').textContent=L('Paste a key first.','الصق مفتاحاً أولاً.');return}q('apist').textContent=L('Saving…','جارٍ الحفظ…');try{let pick=q('apist').dataset.pick;if(!pick){const r=await check(k);pick=r.pick}a={...a,p:detect(k),key:k,model:pick,own:false,via:'',base:''};try{localStorage.setItem(KEYS,JSON.stringify(a));localStorage.setItem('pp-choice','own')}catch{}shut()}catch(e){q('apist').innerHTML=L('Failed: ','فشل: ')+fail(e)}};
 q('apir').onclick=()=>{a={...a,p:'free',key:'',model:'free',own:false,via:'',base:''};try{localStorage.removeItem(KEYS);localStorage.setItem('pp-choice','free')}catch{}shut()};
 dot();
}
function askChoice(){
 const m=document.createElement('div');m.id='apic';
 m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px';
 m.innerHTML='<div style="background:#15181c;color:#eee;border:1px solid #3a3f45;border-radius:14px;padding:20px;max-width:360px;width:100%;font:14px/1.55 system-ui,sans-serif">'
  +'<h3 style="margin:0 0 12px;font-size:16px">'+L('How should I analyse this?','كيف أحلّل هذا؟')+'</h3>'
  +'<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="apio">'+L('Use my own API key','استخدم مفتاحي')+'</button><button type="button" id="apif">'+L('Use the free one','استخدم المجاني')+'</button></div></div>';
 document.body.appendChild(m);
 m.querySelector('#apif').onclick=()=>{try{localStorage.setItem('pp-choice','free')}catch{}m.remove();document.getElementById('run').click()};
 m.querySelector('#apio').onclick=()=>{m.remove();const b=document.getElementById('apib');b&&b.click()};
}
function dot(){const d=document.getElementById('apid');if(!d)return;const own=!!(a.key&&a.p!=='free');d.style.background=own?'#2ecc71':(ready()?'#e8b93a':'#7a8088');const t=own?L('Your own key','مفتاحك الخاص'):(ready()?L('Free model','النموذج المجاني'):L('Not connected','غير متصل'));d.title=t;const n=document.getElementById('apin');if(n)n.innerHTML=t}
function label(){dot();const on=document.getElementById('aion');if(on)on.innerHTML=ready()?L('(connected)','(متصل)'):'';const l=document.getElementById('aifr');if(l&&a.p==='free')l.innerHTML=L(FREE_OFF?'The free model is busy right now.':'You have '+capLeft()+' free questions left today.','بقي لك '+capLeft()+' سؤالاً مجانياً اليوم.');}
const ready=()=>a.p==='free'?!!(FREE_OK===1&&!FREE_OFF):!!(a.model&&(a.key||P[a.p].nokey)),adapter={json,limits:async()=>({webSearch:true}),fresh(){src=null;sug:[]},suggest:()=>sug,path:()=>a.p==='free'?'free':'own key',get label(){return`${P[a.p].n}, ${a.model}`}};
// settings panel
function panel(el,changed){cb=changed;const h=document.createElement('div');h.id='aibox';h.innerHTML=`<details id="aid"><summary>${L('For a fuller answer, add a key for the model you prefer.','للحصول على إجابة أوفى، أضف مفتاحاً للنموذج الذي تفضله.')} <span id="aion"></span></summary><p class="s" id="aifr"></p><p class="s">${L('Without a key, the app finds open sources and you judge them yourself. With one, the model reads and grades them for you.','بدون مفتاح يجد التطبيق مصادر مفتوحة وتحكم عليها بنفسك. ومع مفتاح يقرؤها النموذج ويقيّمها لك.')}</p>
<div class="pick"><label for="aip"><span>${L('Provider','المزوّد')}</span><select id="aip" data-nt>${Object.entries(P).map(([k,p])=>`<option value="${k}">${p.n}</option>`).join('')}</select></label><label for="aik" id="aikl"><span>${L('Your key','مفتاحك')}</span><input id="aik" type="password" autocomplete="off" spellcheck="false" dir="ltr"></label><label for="aim"><span>${L('Model','النموذج')}</span><input id="aim" type="text" list="aiml" autocomplete="off" spellcheck="false" dir="ltr"><datalist id="aiml"></datalist></label></div>
<p class="s"><span id="ain"></span> <a id="aig" target="_blank" rel="noopener noreferrer">${L('Get it here','احصل عليه من هنا')}</a></p>
<label class="ch" id="aiol"><input type="checkbox" id="aio"> <span>${P.gemini.own}</span></label><label class="ch"><input type="checkbox" id="air"> <span>${L('Remember on this device. The key is stored as plain text in this browser, so anyone who uses it can read it.','تذكّر على هذا الجهاز. يُحفظ المفتاح نصاً مكشوفاً في هذا المتصفح، فيستطيع قراءته كل من يستخدمه.')}</span></label>
<label for="aiv" class="via"><span>${L('Local proxy address, only if the browser is refused','عنوان وسيط محلي، فقط إذا رُفض الاتصال من المتصفح')}</span><input id="aiv" type="text" placeholder="http://localhost:8010" dir="ltr" autocomplete="off" spellcheck="false"></label><div class="btns"><button type="button" id="ait">${L('Check the key','تحقق من المفتاح')}</button> <button type="button" id="aif">${L('Forget the key','انسَ المفتاح')}</button></div><p id="ais" role="status" class="s"></p>
<p class="s" id="aiw">${L('Where your question goes: to the provider you choose. Without a search of its own, the app also sends short search words to Wikipedia and to the GDELT news index. Nothing goes to the author of this app.','إلى أين يذهب سؤالك: إلى المزوّد الذي تختاره. وإن لم يكن لديه بحث، يرسل التطبيق كلمات بحث قصيرة إلى ويكيبيديا وفهرس أخبار GDELT. لا يصل شيء إلى صاحب التطبيق.')}</p></details>`;
 el.before(h);const say=(m,w)=>{$('ais').innerHTML=m;$('ais').classList.toggle('bad',!!w)};
 const store=()=>{try{$('air').checked?localStorage.setItem(KEYS,JSON.stringify(a)):localStorage.removeItem(KEYS)}catch{}$('aion').innerHTML=ready()?L('(connected)','(متصل)'):'';changed(ready());if(ready()&&$('res').querySelector('.warn'))$('res').innerHTML=''};
 const show=()=>{const p=P[a.p];$('aip').value=a.p;$('aik').value=a.key;$('aim').value=a.model;$('aio').checked=a.own;$('aiv').value=a.via;$('aion').innerHTML=ready()?L('(connected)','(متصل)'):'';$('ain').innerHTML=p.note;$('aig').href=p.get;$('aikl').hidden=!!p.nokey||!!p.free;$('aiol').hidden=a.p!='gemini';$('aiv').closest('label').hidden=!!p.free;$('aig').hidden=!!p.free;$('aiml').innerHTML='';label();changed(ready())};
 try{const s=JSON.parse(localStorage.getItem(KEYS));if(s&&P[s.p]){a={...a,...s};$('air').checked=true;lock()}}catch{}
 $('aip').onchange=e=>{a={p:e.target.value,key:'',model:P[e.target.value].model,own:false,via:''};say('');show();store()};
 $('aik').oninput=e=>{a.key=e.target.value.trim();store()};$('aim').oninput=e=>{a.model=e.target.value.trim();store()};$('aiv').oninput=e=>{a.via=e.target.value.trim();store()};$('aio').onchange=e=>{a.own=e.target.checked;store()};$('air').onchange=store;
 $('aif').onclick=()=>{a.key='';$('air').checked=false;try{localStorage.removeItem(KEYS)}catch{}show();say(L('The key has been removed from this page and this browser.','أُزيل المفتاح من هذه الصفحة ومن هذا المتصفح.'))};
 $('ait').onclick=async()=>{const p=P[a.p];if(!a.key&&!p.nokey&&!p.free){say(L('Paste a key first.','الصق مفتاحاً أولاً.'),1);return}say(L('Checking…','جارٍ التحقق…'));try{const l=p.list(await http(...p.models(a.key)));$('aiml').innerHTML=l.map(m=>`<option value="${esc(m)}">`).join('');if(!a.model&&l[0]){a.model=l[0];$('aim').value=a.model;store()}say(!l.length?L('Connected, but no model was found.','تم الاتصال، لكن لم يُعثر على نموذج.'):a.model&&!l.includes(a.model)?L(`The key works, but “${esc(a.model)}” is not in its list. Choose another model.`,`المفتاح يعمل، لكن «${esc(a.model)}» ليس ضمن نماذجه. اختر نموذجاً آخر.`):p.nokey?L('Connected.','تم الاتصال.'):L('The key works.','المفتاح يعمل.'),!l.length||(a.model&&!l.includes(a.model)))}catch(e){say(fail(e),1)}};
 show()}
// connect-src must list every host the page may call: the providers offered in
// the panel, the app's own /api/chat, the open sources, and a custom base URL
// when the visitor sets one. Anything missing here is refused by the browser
// before the request leaves the page, which reads as "could not connect".
const HOSTS=['https://generativelanguage.googleapis.com','https://api.anthropic.com','https://api.openai.com','https://openrouter.ai','https://api.groq.com','https://api.mistral.ai','https://api.together.ai','https://text.pollinations.ai',WIKI,WIKIAR,NEWS];
function lock(){const old=document.getElementById('pp-csp');if(old)old.remove();
 const custom=(()=>{try{const u=new URL(a.base);return u.origin&&/^https?:$/.test(u.protocol)?u.origin:''}catch{return''}})();
 const m=document.createElement('meta');m.id='pp-csp';m.httpEquiv='Content-Security-Policy';
 m.content=`connect-src 'self' ${HOSTS.join(' ')} http://localhost:* http://127.0.0.1:*${custom?' '+custom:''}`;
 document.head.append(m)}
probe();api();
 document.addEventListener('click',e=>{const r=e.target.closest&&e.target.closest('#run');if(!r)return;let c=null;try{c=localStorage.getItem('pp-choice')}catch{}if(!c){e.preventDefault();e.stopPropagation();askChoice()}},true);
return{panel,ready,adapter,lock,search}})();
