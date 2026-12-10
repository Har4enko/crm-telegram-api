import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, appendFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const hash = value => createHash('sha256').update(value).digest('hex');
const fields = ['name','phone','email','country','product','quantity','comment'];
const countries = new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' '));
export function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Expected a JSON object');
  const lead = {};
  for (const field of fields.filter(f=>f!=='quantity')) {
    const value = input[field];
    const max = field==='comment'?1000:field==='email'?254:field==='product'?200:100;
    if (typeof value !== 'string' || value.trim().length>max || (field!=='comment' && !value.trim())) throw Error(`Invalid ${field}`);
    lead[field]=value.trim();
  }
  if (!/^\+[0-9 ()-]+$/.test(lead.phone)) throw Error('Invalid phone');
  lead.phone=lead.phone.replace(/[ ()-]/g,'');
  if (!/^\+[1-9]\d{7,14}$/.test(lead.phone)) throw Error('Invalid phone');
  lead.email=lead.email.toLowerCase();
  if (!/^[^\s@]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(lead.email) || lead.email.includes('..')) throw Error('Invalid email');
  lead.country=lead.country.toUpperCase();
  if (!countries.has(lead.country)) throw Error('Invalid country (ISO alpha-2 required)');
  if (!Number.isSafeInteger(input.quantity)||input.quantity<1) throw Error('Invalid quantity');
  lead.quantity=input.quantity;
  return lead;
}
export function telegramSender(token, chatId) {
  return async lead => {
    const response=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chatId,text:['New CRM lead',...fields.map(f=>`${f}: ${lead[f]}`)].join('\n')}),signal:AbortSignal.timeout(10000)});
    const result=await response.json();
    if (!response.ok || result.ok!==true) throw Error('Telegram delivery failed');
  };
}
export function createServer({apiKey,sendLead,store=resolve('data/accepted.jsonl')}) {
  mkdirSync(dirname(store),{recursive:true});
  const accepted=new Set();
  try { for (const line of readFileSync(store,'utf8').split('\n').filter(Boolean)) { if (!/^[a-f0-9]{64}$/.test(line)) throw Error('Corrupt duplicate store'); accepted.add(line); } } catch(e) { if(e.code!=='ENOENT') throw e; }
  const pending=new Set();
  return http.createServer(async(req,res)=>{
    const reply=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
    if(req.url!=='/leads') return reply(404,{error:'Not found'});
    if(req.method!=='POST') return reply(405,{error:'Use POST'});
    const key=req.headers['x-api-key'];
    if(typeof key!=='string'||!timingSafeEqual(Buffer.from(hash(key)),Buffer.from(hash(apiKey)))) return reply(401,{error:'Invalid API key'});
    let lead;
    try {
      if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) throw Error('Expected application/json');
      let size=0; const chunks=[];
      for await(const chunk of req){size+=chunk.length;if(size<=16384) chunks.push(chunk);}
      if(size>16384) throw Error('Body too large');
      lead=validate(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    } catch(e){return reply(400,{error:e instanceof SyntaxError?'Malformed JSON':e.message});}
    const id=hash(JSON.stringify(fields.map(f=>typeof lead[f]==='string'?lead[f].toLowerCase():lead[f])));
    if(accepted.has(id)||pending.has(id)) return reply(409,{error:'Duplicate lead'});
    pending.add(id);
    try {
      try { await sendLead(lead); } catch { return reply(502,{error:'Telegram unavailable'}); }
      try { appendFileSync(store,id+'\n',{encoding:'utf8',flush:true}); accepted.add(id); } catch { accepted.add(id); return reply(500,{error:'Delivered but persistence failed; investigate before retrying'}); }
      return reply(201,{message:'Lead accepted'});
    } finally {pending.delete(id);}
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {API_KEY,TELEGRAM_BOT_TOKEN,TELEGRAM_CHAT_ID,PORT}=process.env;
  if(!API_KEY||!TELEGRAM_BOT_TOKEN||!TELEGRAM_CHAT_ID||!PORT||!/^\d+$/.test(PORT)||Number(PORT)<1||Number(PORT)>65535) throw Error('Configure .env');
  const server=createServer({apiKey:API_KEY,sendLead:telegramSender(TELEGRAM_BOT_TOKEN,TELEGRAM_CHAT_ID)});
  server.listen(Number(PORT),'127.0.0.1',()=>console.log(`CRM API listening at http://127.0.0.1:${PORT}/leads`));
}
