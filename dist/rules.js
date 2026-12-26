'use strict';
/* 값 규칙: 데이터 형식 → 변환, 인쇄 조건, 계산식, 입력 양식. 화면·미리보기·인쇄가 같은 함수를 쓴다.
   사용자가 쓴 글은 코드로 실행하지 않는다(계산식은 아래 해석기만 사용). */
const ruleErrors=[];

/* ---------- 계산식: 사칙연산 · 글자 잇기(&) · 비교 ---------- */
function evaluateExpression(source,ref){
  const text=String(source);
  if(text.length>300)throw Error('계산식이 너무 깁니다');
  const tokens=[],pattern=/\s*(?:(\d+(?:\.\d+)?)|"([^"]*)"|\[([^\]]*)\]|(<>|<=|>=|[-+*/&()=<>]))/y;
  let at=0;
  while(at<text.length){
    if(/^\s+$/.test(text.slice(at)))break;
    pattern.lastIndex=at;const m=pattern.exec(text);
    if(!m)throw Error(`계산식을 읽을 수 없습니다: ${text.slice(at,at+10).trim()}`);
    at=pattern.lastIndex;
    if(m[1]!==undefined)tokens.push({value:Number(m[1])});
    else if(m[2]!==undefined)tokens.push({value:m[2]});
    else if(m[3]!==undefined)tokens.push({field:m[3]});
    else tokens.push({op:m[4]});
  }
  let pos=0,depth=0;
  const peek=()=>tokens[pos]?.op;
  const number=v=>{const n=typeof v==='number'?v:Number(String(v).replace(/,/g,'').trim()||NaN);if(!Number.isFinite(n))throw Error(`숫자가 아닌 값이 있습니다: ${String(v).slice(0,20)||'(빈 값)'}`);return n};
  const show=v=>typeof v==='number'?String(Math.round(v*1e10)/1e10):typeof v==='boolean'?(v?'1':'0'):String(v);
  const primary=()=>{
    if(++depth>50)throw Error('계산식이 너무 복잡합니다');
    const t=tokens[pos++];let v;
    if(!t)throw Error('계산식이 끝나지 않았습니다');
    if(t.value!==undefined)v=t.value;
    else if(t.field!==undefined)v=ref(t.field);
    else if(t.op==='('){v=compare();if(tokens[pos++]?.op!==')')throw Error('닫는 괄호가 없습니다')}
    else if(t.op==='-')v=-number(primary());
    else throw Error(`계산식의 ${t.op} 위치가 잘못됐습니다`);
    depth--;return v;
  };
  const product=()=>{let v=primary();while(peek()==='*'||peek()==='/'){const op=tokens[pos++].op,b=number(primary());if(op==='/'&&!b)throw Error('0으로 나눌 수 없습니다');v=op==='*'?number(v)*b:number(v)/b}return v};
  const sum=()=>{let v=product();while(peek()==='+'||peek()==='-'){const op=tokens[pos++].op,b=number(product());v=op==='+'?number(v)+b:number(v)-b}return v};
  const join=()=>{let v=sum();while(peek()==='&'){pos++;v=show(v)+show(sum())}return v};
  const compare=()=>{let v=join();while(['=','<>','<','>','<=','>='].includes(peek())){const op=tokens[pos++].op,b=join(),c=compareValues(show(v),show(b));v=op==='='?c===0:op==='<>'?c!==0:op==='<'?c<0:op==='>'?c>0:op==='<='?c<=0:c>=0}return v};
  const result=compare();
  if(pos<tokens.length)throw Error('계산식 뒤에 남는 글자가 있습니다');
  return show(result);
}
function compareValues(a,b){
  const n=v=>{const t=String(v).replace(/,/g,'').trim();return t===''?NaN:Number(t)};
  const x=n(a),y=n(b);
  if(Number.isFinite(x)&&Number.isFinite(y))return Math.sign(x-y);
  return Math.sign(String(a).localeCompare(String(b),'ko',{numeric:true}));
}
/* 계산식·조건에서 [이름]의 값. 없는 이름이면 오류 */
function fieldValue(name,row,index,seq){
  if(name==='일련번호'||name.startsWith('입력:')||isSpecial(name))return resolve(`{{${name}}}`,row,index,seq);
  const v=lookup(name,row);
  if(v==null){if(doc.rows.length)throw Error(`필드 '${name}'가 데이터에 없습니다`);return examples[name]??''}
  return String(v);
}

/* ---------- 데이터 형식 ---------- */
function parseDate(text){
  const t=String(text).trim();
  const m=t.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\.?$/)||t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if(!m)return null;
  const [y,mo,d]=m.slice(1).map(Number),date=new Date(2000,0,1);date.setFullYear(y,mo-1,d);
  return date.getFullYear()===y&&date.getMonth()===mo-1&&date.getDate()===d?date:null;
}
/* 달을 먼저 더하고 날을 더한다. 더한 달에 그 날짜가 없으면 그 달의 말일(1월 31일 + 1개월 = 2월 말일) */
function addToDate(date,months=0,days=0){
  const out=new Date(date);
  if(months){const day=out.getDate();out.setDate(1);out.setMonth(out.getMonth()+months);const last=new Date(out);last.setMonth(last.getMonth()+1,0);out.setDate(Math.min(day,last.getDate()))}
  if(days)out.setDate(out.getDate()+days);
  return out;
}
function formatValue(f,text){
  if(!f||!f.type||f.type==='text'||text==='')return text;
  if(f.type==='date'){
    const date=parseDate(text);if(!date)throw Error(`날짜로 읽을 수 없습니다: ${text.slice(0,20)}`);
    return formatDate(addToDate(date,f.addMonths||0,f.addDays||0),f.outFormat||'yyyy-MM-dd');
  }
  const clean=text.replace(/[,\s₩원]/g,''),n=Number(clean);
  if(clean===''||!Number.isFinite(n))throw Error(`숫자로 읽을 수 없습니다: ${text.slice(0,20)}`);
  const digits=Number.isInteger(f.decimals)?f.decimals:undefined;
  const places=digits??(clean.split('.')[1]?.length||0);
  let out=Math.abs(n).toFixed(Math.min(10,places));
  if(f.group!==false){const [int,frac]=out.split('.');out=int.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(frac?'.'+frac:'')}
  const sign=n<0&&Number(out.replace(/,/g,''))?'-':'';
  if(f.type==='currency'){const symbol=f.symbol??'원';return symbol==='원'?sign+out+'원':sign+symbol+out}
  return sign+out;
}

/* ---------- 변환(위에서 아래로) ---------- */
const TRANSFORMS={cut:'자르기',pad:'글자 수 맞추기',replace:'찾아 바꾸기',affix:'앞뒤 붙이기',filter:'글자 거르기',case:'대소문자'};
function applyTransform(t,text){
  const chars=[...text];
  if(t.type==='cut'){const start=Math.max(1,t.start||1)-1;return chars.slice(start,t.length?start+t.length:undefined).join('')}
  if(t.type==='pad'){
    const length=t.length||0,fill=[...(t.char||'0')][0];
    if(chars.length>=length)return chars.slice(0,t.truncate?length:undefined).join('');
    const add=fill.repeat(length-chars.length);return t.side==='right'?text+add:add+text;
  }
  if(t.type==='replace')return t.find?text.split(t.find).join(t.with||''):text;
  if(t.type==='affix')return text===''&&t.skipEmpty?'':(t.prefix||'')+text+(t.suffix||'');
  if(t.type==='filter'){
    if(t.keep==='digits')return text.replace(/\D/g,'');
    if(t.keep==='letters')return text.replace(/[^\p{L}]/gu,'');
    if(t.keep==='alnum')return text.replace(/[^\p{L}\p{N}]/gu,'');
    if(t.keep==='nospace')return text.replace(/\s/g,'');
    if(t.keep==='trim')return text.trim();
    return chars.filter(c=>!(t.chars||'').includes(c)).join('');
  }
  if(t.type==='case')return t.mode==='lower'?text.toLowerCase():t.mode==='title'?text.toLowerCase().replace(/(^|\s)\p{L}/gu,c=>c.toUpperCase()):text.toUpperCase();
  return text;
}
/* 개체의 최종 값과 오류 */
function itemValue(it,row,index,seq){
  const before=ruleErrors.length;
  let text=resolve(it.content,row,index,seq),error=ruleErrors[before];
  ruleErrors.length=before;
  const raw=text;
  if(!error)try{
    text=formatValue(it.format,text);
    for(const t of it.transforms||[])if(t.on!==false)text=applyTransform(t,text).slice(0,4000);
  }catch(e){error=e.message}
  return {text:error?'':text,raw,error};
}
const itemText=(it,row,index,seq)=>itemValue(it,row,index,seq).text;

/* ---------- 인쇄 조건 ---------- */
const OPERATORS=[['equals','같음'],['differs','다름'],['gt','보다 큼'],['lt','보다 작음'],['contains','포함'],['empty','비어 있음'],['truthy','참(예·Y·1)']];
function testRule(rule,row,index,seq){
  if(rule.rules)return testGroup(rule,row,index,seq);
  const v=fieldValue(rule.field||'',row,index,seq),w=String(rule.value??'');
  switch(rule.op){
    case 'differs':return v!==w;
    case 'gt':return v.trim()!==''&&compareValues(v,w)>0;
    case 'lt':return v.trim()!==''&&compareValues(v,w)<0;
    case 'contains':return v.includes(w);
    case 'empty':return !v.trim();
    case 'truthy':return !['','0','n','no','false','아니오','아니요','x','거짓'].includes(v.trim().toLowerCase());
    default:return v===w;
  }
}
function testGroup(group,row,index,seq){
  const list=group.rules||[];
  if(!list.length)return true;
  return group.join==='or'?list.some(r=>testRule(r,row,index,seq)):list.every(r=>testRule(r,row,index,seq));
}
/* {print: 인쇄할지, error: 조건을 따질 수 없는 까닭} */
function conditionResult(it,row=doc.rows[rowIndex]||{},index=rowIndex,seq=index){
  const c=it.when;
  if(!c||c.mode==='always')return {print:true};
  if(c.mode==='never')return {print:false};
  const before=ruleErrors.length;
  try{
    let print;
    if(c.mode==='expr'){const v=evaluateExpression(c.expr||'1',name=>fieldValue(name,row,index,seq));print=!['','0'].includes(v.trim())}
    else print=testGroup(c,row,index,seq);
    const error=ruleErrors[before];ruleErrors.length=before;
    return error?{print:true,error}:{print};
  }catch(e){ruleErrors.length=before;return {print:true,error:e.message}}
}
const printsOn=(it,row,index,seq)=>!it.hidden&&conditionResult(it,row,index,seq).print;
/* 현재 데이터에서 몇 줄에 인쇄되는지 */
function conditionCount(it){
  const rows=doc.rows.length?doc.rows:[{}];
  return rows.filter((row,i)=>conditionResult(it,row,i,i).print).length;
}
/* 조건·계산식이 쓰는 필드 이름(연결 검사용) */
function ruleFields(it){
  const out=[];
  const walk=r=>r.rules?r.rules.forEach(walk):r.field&&out.push(r.field);
  if(it.when?.mode==='rules')walk(it.when);
  const sources=[...String(it.content||'').matchAll(/\{\{=([^{}]+)\}\}/g)].map(m=>m[1]);
  if(it.when?.mode==='expr')sources.push(it.when.expr||'');
  for(const s of sources)for(const m of s.matchAll(/"[^"]*"|\[([^\]]*)\]/g))if(m[1]!==undefined)out.push(m[1]);
  return out.filter(n=>n!=='일련번호'&&!n.startsWith('입력:')&&!isSpecial(n));
}

/* ---------- 데이터 입력 양식 ---------- */
const CONTROL_TYPES=[['text','글자 입력'],['number','숫자 입력'],['date','날짜 선택'],['list','목록 상자'],['check','체크 상자']];
const formFields=()=>doc.form?.fields||[];
let formValues={};
const formKey=name=>`${doc.name}|${name}`;
const rememberedForm=()=>{try{return JSON.parse(localStorage.getItem('labelpos.form'))||{}}catch{return {}}};
const todayText=()=>formatDate(new Date(),'yyyy-MM-dd');
function formValue(name){
  const f=formFields().find(x=>x.name===name);
  if(!f)return '';
  if(Object.hasOwn(formValues,formKey(name)))return formValues[formKey(name)];
  if(f.remember){const v=rememberedForm()[formKey(name)];if(typeof v==='string')return v}
  if(f.type==='date'&&f.default==='오늘')return todayText();
  if(f.type==='check')return f.default==='Y'?'Y':'N';
  return f.default||'';
}
function setFormValue(name,value){
  formValues[formKey(name)]=String(value).slice(0,500);
  if(formFields().find(x=>x.name===name)?.remember){try{localStorage.setItem('labelpos.form',JSON.stringify({...rememberedForm(),[formKey(name)]:formValues[formKey(name)]}))}catch{}}
}
const missingInputs=()=>formFields().filter(f=>f.required&&!formValue(f.name).trim());
const invalidInputs=()=>formFields().filter(f=>{const v=formValue(f.name).trim();return v&&((f.type==='number'&&!Number.isFinite(Number(v.replace(/,/g,''))))||(f.type==='date'&&!parseDate(v)))});
/* 내용에 쓰인 {{입력:이름}} 가운데 양식에 없는 것을 만든다 */
function createMissingControls(){
  const have=new Set(formFields().map(f=>f.name)),added=[];
  for(const it of doc.items)for(const m of String(it.content).matchAll(/\{\{입력:([^{}]+)\}\}/g))if(!have.has(m[1])){have.add(m[1]);added.push(newControl('text',m[1]))}
  if(added.length)doc.form={fields:[...formFields(),...added]};
  return added.length;
}
function newControl(type,name){
  const names=new Set(formFields().map(f=>f.name));
  if(!name){let n=1;const base={text:'입력',number:'숫자',date:'날짜',list:'목록',check:'확인'}[type];while(names.has(base+n))n++;name=base+n}
  return {id:uid(),name,label:name,type,options:type==='list'?['항목1','항목2']:[],default:type==='date'?'오늘':'',required:false,remember:false};
}

/* ---------- 불러온 파일 검사 ---------- */
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const str=(v,n=200)=>String(v??'').slice(0,n);
const int=(v,min,max)=>{const n=Number(v);return v!==null&&v!==''&&Number.isFinite(n)?Math.max(min,Math.min(max,Math.trunc(n))):undefined};
const one=(v,list)=>list.includes(v)?v:list[0];
function cleanRule(r,depth){
  if(!plain(r))return null;
  if(Array.isArray(r.rules))return depth>2?null:{join:one(r.join,['and','or']),rules:r.rules.slice(0,20).map(x=>cleanRule(x,depth+1)).filter(Boolean)};
  return {field:str(r.field,100),op:one(r.op,OPERATORS.map(o=>o[0])),value:str(r.value)};
}
function cleanFormat(f){
  if(!plain(f)||!['number','currency','date'].includes(f.type))return undefined;
  const out={type:f.type};
  if(f.type==='date'){out.outFormat=str(f.outFormat,40).replace(/[{}<>]/g,'')||'yyyy-MM-dd';out.addDays=int(f.addDays,-36500,36500)||0;out.addMonths=int(f.addMonths,-1200,1200)||0}
  else{const d=int(f.decimals,0,6);if(d!==undefined)out.decimals=d;out.group=f.group!==false;if(f.type==='currency')out.symbol=str(f.symbol??'원',3)}
  return out;
}
function cleanTransform(t){
  if(!plain(t)||!Object.hasOwn(TRANSFORMS,t.type))return null;
  const out={type:t.type,on:t.on!==false};
  if(t.type==='cut'){out.start=int(t.start,1,4000)||1;out.length=int(t.length,0,4000)||0}
  if(t.type==='pad'){out.length=int(t.length,0,200)||0;out.char=str(t.char||'0',2);out.side=one(t.side,['left','right']);out.truncate=!!t.truncate}
  if(t.type==='replace'){out.find=str(t.find,100);out.with=str(t.with,100)}
  if(t.type==='affix'){out.prefix=str(t.prefix,100);out.suffix=str(t.suffix,100);out.skipEmpty=!!t.skipEmpty}
  if(t.type==='filter'){out.keep=one(t.keep,['digits','letters','alnum','nospace','trim','remove']);out.chars=str(t.chars,100)}
  if(t.type==='case')out.mode=one(t.mode,['upper','lower','title']);
  return out;
}
function cleanItemRules(it){
  const format=cleanFormat(it.format);if(format)it.format=format;else delete it.format;
  const list=Array.isArray(it.transforms)?it.transforms.slice(0,20).map(cleanTransform).filter(Boolean):[];
  if(list.length)it.transforms=list;else delete it.transforms;
  const c=it.when;
  if(plain(c)&&['never','rules','expr'].includes(c.mode)){
    it.when=c.mode==='never'?{mode:'never'}:c.mode==='expr'?{mode:'expr',expr:str(c.expr,300)}:{mode:'rules',...cleanRule({join:c.join,rules:Array.isArray(c.rules)?c.rules:[]},0)};
  }else delete it.when;
}
function cleanDocRules(d){
  if(plain(d.form)&&Array.isArray(d.form.fields)){
    const names=new Set();
    d.form={fields:d.form.fields.slice(0,50).filter(plain).map(f=>({id:str(f.id,60)||uid(),name:str(f.name,60).replace(/[{}\[\]]/g,''),label:str(f.label,100),type:one(f.type,CONTROL_TYPES.map(t=>t[0])),options:(Array.isArray(f.options)?f.options:[]).slice(0,100).map(v=>str(v,100)),default:str(f.default),required:!!f.required,remember:!!f.remember})).filter(f=>f.name&&!names.has(f.name)&&names.add(f.name))};
  }else delete d.form;
  if(plain(d.meta))d.meta={memo:str(d.meta.memo,1000),author:str(d.meta.author,100)};else delete d.meta;
  const p=d.paper;
  if(p.shape!==undefined&&!['rect','ellipse'].includes(p.shape))delete p.shape;
  for(const k of ['cols','rows'])if(p[k]!==undefined){const n=int(p[k],1,100);if(n)p[k]=n;else delete p[k]}
  if(p.bgImage!==undefined&&!(typeof p.bgImage==='string'&&p.bgImage.length<=2200000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.bgImage)))delete p.bgImage;
}
