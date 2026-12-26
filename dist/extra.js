'use strict';
/* 형식·변환·인쇄 조건 창, 데이터 입력 양식, 인쇄 이력, 구성 요소, 최근 라벨, 문서·환경 설정. dialogs.js 다음에 불러온다. */
const readList=key=>{try{const v=JSON.parse(localStorage.getItem(key));return Array.isArray(v)?v:[]}catch{return []}};
const writeList=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{toast('이 기기의 저장 공간이 부족합니다.');return false}};

/* ---------- 환경 설정 ---------- */
const prefsDefault={snapStep:1,gridSize:5,newDpi:203,history:true};
let prefs={...prefsDefault,...readStore('labelpos.prefs')};
function applyPrefs(){
  prefs.snapStep=[.1,.5,1].includes(prefs.snapStep)?prefs.snapStep:1;
  prefs.gridSize=[1,2,5,10].includes(prefs.gridSize)?prefs.gridSize:5;
  defaults.dpi=[203,300,600].includes(prefs.newDpi)?prefs.newDpi:203;
}
applyPrefs();
function openPrefs(){
  openWindow({title:'환경 설정',className:'small',restore:false,
    render:main=>{main.innerHTML=`${F.sel('snapStep','끌 때 맞춤 이동 단위',[[.1,'0.1 mm'],[.5,'0.5 mm'],[1,'1 mm']],prefs.snapStep)}${F.sel('gridSize','격자 간격',[[1,'1 mm'],[2,'2 mm'],[5,'5 mm'],[10,'10 mm']],prefs.gridSize)}${F.sel('newDpi','새 라벨의 기본 해상도',[[203,'203 dpi'],[300,'300 dpi'],[600,'600 dpi']],prefs.newDpi)}${F.chk('history','인쇄 이력 남기기 (이 기기에만)',prefs.history)}<div class="buttons"><button type="button" data-win="forget">기억한 입력 값 지우기</button></div>`},
    foot:()=>'<span></span><button type="button" class="primary" data-win="cancel">닫기</button>',
    command:cmd=>{if(cmd==='forget'){localStorage.removeItem('labelpos.form');formValues={};renderAll();toast('기억한 입력 값을 지웠습니다.')}},
    change:e=>{
      const key=e.target.dataset.k;if(!key)return;
      prefs[key]=key==='history'?e.target.checked:Number(e.target.value);
      writeStore('labelpos.prefs',prefs);applyPrefs();renderCanvas();
    }});
}

/* ---------- 인쇄 조건 ---------- */
function conditionLabel(it){
  const c=it.when;
  if(!c)return '항상 인쇄';
  if(c.mode==='never')return '인쇄 안 함';
  return `${c.mode==='expr'?'계산식':'조건'} · ${doc.rows.length?`${doc.rows.length.toLocaleString()}줄 중 `:''}${conditionCount(it).toLocaleString()}줄에서 인쇄`;
}
const conditionFields=()=>[...fieldNames(),...formFields().map(f=>'입력:'+f.name),'일련번호'];
function openCondition(id,after){
  const target=id||current()?.id;
  if(!target)return toast('개체를 먼저 선택하세요.');
  const find=()=>doc.items.find(i=>i.id===target);
  const blank=()=>({field:conditionFields()[0],op:'equals',value:''});
  const at=path=>path.split('.').filter(Boolean).reduce((node,i)=>node.rules[Number(i)],find().when);
  const ruleRow=(rule,path)=>rule.rules?`<div class="group"><div class="rule">묶음: <select data-join="${path}">${opt([['and','모두 만족(그리고)'],['or','하나라도(또는)']],rule.join)}</select><button type="button" data-win="addRule" data-path="${path}">+ 조건</button><button type="button" data-win="dropRule" data-path="${path}" aria-label="묶음 빼기">${icon('trash-2')}</button></div>${rule.rules.map((r,i)=>ruleRow(r,`${path}.${i}`)).join('')}</div>`
    :`<div class="rule"><select data-rule="${path}" data-part="field" aria-label="데이터 원본">${opt([...new Set([...conditionFields(),rule.field])].map(f=>[f,f]),rule.field)}</select><select data-rule="${path}" data-part="op" aria-label="비교">${opt(OPERATORS,rule.op)}</select><input type="text" data-rule="${path}" data-part="value" value="${esc(rule.value)}" aria-label="값" ${rule.op==='empty'||rule.op==='truthy'?'disabled':''}><button type="button" data-win="dropRule" data-path="${path}" aria-label="조건 빼기">${icon('trash-2')}</button></div>`;
  openWindow({title:'인쇄 조건',className:'condition',pages:[['always','항상 인쇄'],['never','인쇄 안 함'],['rules','조건'],['expr','계산식']],page:find().when?.mode||'always',onClose:after,
    onPage:w=>{
      const it=find();
      if(w.page==='always')delete it.when;else if(w.page==='never')it.when={mode:'never'};
      else if(w.page==='rules'&&it.when?.mode!=='rules')it.when={mode:'rules',join:'and',rules:[blank()]};
      else if(w.page==='expr'&&it.when?.mode!=='expr')it.when={mode:'expr',expr:'1'};
      renderCanvas();
    },
    render:(main,w)=>{
      const it=find(),c=it.when;
      let body=w.page==='always'?'<p>모든 줄에서 인쇄합니다.</p>':w.page==='never'?'<p>이 개체는 인쇄하지 않습니다. 화면에는 흐리게 보입니다.</p>':w.page==='rules'
        ?`<label>다음을<select data-join="">${opt([['and','모두 만족(그리고) 하면 인쇄'],['or','하나라도 만족(또는) 하면 인쇄']],c.join)}</select></label>${c.rules.map((r,i)=>ruleRow(r,String(i))).join('')}<div class="buttons"><button type="button" data-win="addRule" data-path="">+ 조건</button><button type="button" data-win="addGroup">+ 묶음</button></div>`
        :`<label>계산 결과가 0이나 빈 값이 아니면 인쇄<input type="text" data-expr value="${esc(c.expr)}" placeholder='[수량]>0'></label><p>[필드 이름], 숫자, "글자", + - * /, &amp;, = &lt;&gt; &gt; &lt; &gt;= &lt;=</p>`;
      const error=conditionResult(it).error,count=conditionCount(it);
      main.innerHTML=`<h3>${esc(it.name||typeNames[it.type])}</h3>${body}${error?`<p class="bad">${esc(error)}</p>`:''}<div class="condition-count">지금 데이터로 확인: <b>${(doc.rows.length||1).toLocaleString()}줄 중 ${count.toLocaleString()}줄에서 인쇄</b></div>`;
    },
    command:(cmd,w,t)=>{
      const path=t.dataset.path;
      if(cmd==='addRule')at(path).rules.push(blank());
      else if(cmd==='addGroup')find().when.rules.push({join:'or',rules:[blank()]});
      else if(cmd==='dropRule'){const parts=path.split('.'),i=Number(parts.pop());at(parts.join('.')).rules.splice(i,1)}
      renderCanvas();w.draw();
    },
    change:(e,w)=>{
      const el=e.target;
      if(el.dataset.join!==undefined)at(el.dataset.join).join=el.value;
      else if(el.dataset.rule!==undefined)at(el.dataset.rule)[el.dataset.part]=el.value;
      else if(el.dataset.expr!==undefined)find().when.expr=el.value.slice(0,300);
      else return;
      renderCanvas();w.draw();
    }});
}

/* ---------- 속성 창: 데이터 형식 · 변환 ---------- */
const DATE_FORMATS=['yyyy-MM-dd','yyyy.MM.dd','yyyy/MM/dd','yy.MM.dd','yyyy년 M월 d일','MM/dd','yyyyMMdd'];
const newTransform=type=>({type,on:true,...{cut:{start:1,length:0},pad:{length:8,char:'0',side:'left'},replace:{find:'',with:''},affix:{prefix:'',suffix:''},filter:{keep:'digits',chars:''},case:{mode:'upper'}}[type]});
function beforeAfter(it){
  const v=itemValue(it);
  return `<dl class="before-after"><dt>원래 값</dt><dd>${esc(v.raw)||'(빈 값)'}</dd><dt>적용 뒤</dt><dd><b>${v.error?`<span class="bad">${esc(v.error)}</span>`:esc(v.text)||'(빈 값)'}</b></dd></dl>`;
}
const tIn=(i,key,label,value,type='text',extra='')=>`<label>${label}<input type="${type}" data-t="${i}" data-key="${key}" value="${esc(value??'')}" ${extra}></label>`;
const tSel=(i,key,label,list,value)=>`<label>${label}<select data-t="${i}" data-key="${key}">${opt(list,value)}</select></label>`;
function transformFields(t,i){
  if(t.type==='cut')return tIn(i,'start','몇 번째 글자부터',t.start,'number','min="1" max="4000"')+tIn(i,'length','몇 글자 (0=끝까지)',t.length,'number','min="0" max="4000"');
  if(t.type==='pad')return tIn(i,'length','글자 수',t.length,'number','min="0" max="200"')+tIn(i,'char','채울 글자',t.char,'text','maxlength="1"')+tSel(i,'side','채우는 쪽',[['left','앞'],['right','뒤']],t.side)+tSel(i,'truncate','길면',[['','그대로'],['1','잘라냄']],t.truncate?'1':'');
  if(t.type==='replace')return tIn(i,'find','찾을 글자',t.find)+tIn(i,'with','바꿀 글자',t.with);
  if(t.type==='affix')return tIn(i,'prefix','앞에',t.prefix)+tIn(i,'suffix','뒤에',t.suffix)+tSel(i,'skipEmpty','값이 비면',[['','붙임'],['1','안 붙임']],t.skipEmpty?'1':'');
  if(t.type==='filter')return tSel(i,'keep','방식',[['digits','숫자만 남기기'],['letters','글자(한글·영문)만'],['alnum','글자와 숫자만'],['nospace','모든 공백 빼기'],['trim','앞뒤 공백 빼기'],['remove','아래 글자 빼기']],t.keep)+(t.keep==='remove'?tIn(i,'chars','뺄 글자',t.chars):'');
  return tSel(i,'mode','방식',[['upper','모두 대문자'],['lower','모두 소문자'],['title','단어 첫 글자만 대문자']],t.mode);
}
function rulePage(main,w,it){
  const f=it.format||{type:'text'};
  if(w.page==='format'){
    let body=`<label>종류<select data-f="type">${opt([['text','글자 (그대로, 앞자리 0 유지)'],['number','숫자'],['currency','통화'],['date','날짜']],f.type)}</select></label>`;
    if(f.type==='number'||f.type==='currency')body+=`<div class="grid2"><label>소수 자릿수 (비우면 원래대로)<input type="number" data-f="decimals" min="0" max="6" value="${f.decimals??''}"></label><label>천 단위 쉼표<select data-f="group">${opt([['1','넣기'],['','빼기']],f.group===false?'':'1')}</select></label>${f.type==='currency'?`<label>화폐 표시<select data-f="symbol">${opt([['원','뒤에 원'],['₩','앞에 ₩'],['$','앞에 $'],['¥','앞에 ¥'],['€','앞에 €']],f.symbol??'원')}</select></label>`:''}</div>`;
    if(f.type==='date')body+=`<div class="grid2"><label>표시 모양<select data-f="outFormat">${opt([...new Set([...DATE_FORMATS,f.outFormat||'yyyy-MM-dd'])].map(v=>[v,v]),f.outFormat||'yyyy-MM-dd')}</select></label><label>직접 입력<input type="text" data-f="outFormat" value="${esc(f.outFormat||'yyyy-MM-dd')}" maxlength="40"></label><label>더할 개월 수<input type="number" data-f="addMonths" min="-1200" max="1200" value="${f.addMonths||0}"></label><label>더할 날 수<input type="number" data-f="addDays" min="-36500" max="36500" value="${f.addDays||0}"></label></div><p>소비기한 = 제조일 + 개월 + 일. 개월을 먼저 더하고, 그 달에 같은 날짜가 없으면 그 달 말일로 합니다(1월 31일 + 1개월 = 2월 말일). 읽는 날짜: 2026-01-31, 2026.1.31, 20260131.</p>`;
    main.innerHTML=`<h3>데이터 형식</h3>${body}${beforeAfter(it)}`;
  }else{
    const list=it.transforms||[];
    main.innerHTML=`<h3>변환</h3><p>위에서 아래로 차례로 적용합니다. 데이터 형식을 먼저 적용한 값이 들어옵니다.</p>${list.map((t,i)=>`<div class="transform"><div class="head"><label class="check"><input type="checkbox" data-t="${i}" data-key="on" ${t.on!==false?'checked':''}>${i+1}. ${TRANSFORMS[t.type]}</label><span></span><button type="button" data-x="up" data-i="${i}" ${i?'':'disabled'} aria-label="위로">${icon('arrow-up')}</button><button type="button" data-x="down" data-i="${i}" ${i<list.length-1?'':'disabled'} aria-label="아래로">${icon('arrow-down')}</button><button type="button" data-x="drop" data-i="${i}" aria-label="빼기">${icon('trash-2')}</button></div><div class="grid2">${transformFields(t,i)}</div></div>`).join('')}<label>변환 추가<select data-add-transform><option value="">고르세요</option>${opt(Object.entries(TRANSFORMS),null)}</select></label>${beforeAfter(it)}`;
  }
}
const basePropsPage=propsPage;
propsPage=function(main,w){
  const it=doc.items.find(i=>i.id===w.state.id);
  main.onchange=main.onclick=null;
  if(!it||(w.page!=='format'&&w.page!=='transform'))return basePropsPage(main,w);
  rulePage(main,w,it);
  const redraw=()=>{renderCanvas();w.draw()};
  main.onchange=e=>{
    const el=e.target,now=doc.items.find(i=>i.id===w.state.id);
    if(el.dataset.f){
      const key=el.dataset.f,f={...(now.format||{type:'text'})};
      f[key]=key==='group'?!!el.value:['addMonths','addDays'].includes(key)?Math.trunc(Number(el.value)||0):key==='decimals'?(el.value===''?undefined:Math.max(0,Math.min(6,Math.trunc(Number(el.value))))):el.value;
      const clean=cleanFormat(f);if(clean)now.format=clean;else delete now.format;
      redraw();
    }else if(el.dataset.addTransform!==undefined&&el.value){now.transforms=[...(now.transforms||[]),newTransform(el.value)].slice(0,20);redraw()}
    else if(el.dataset.t!==undefined){
      const t=now.transforms[Number(el.dataset.t)],key=el.dataset.key;
      t[key]=key==='on'?el.checked:key==='truncate'||key==='skipEmpty'?!!el.value:el.type==='number'?Number(el.value):el.value;
      now.transforms=now.transforms.map(cleanTransform).filter(Boolean);redraw();
    }
  };
  main.onclick=e=>{
    const b=e.target.closest('[data-x]');if(!b)return;
    const now=doc.items.find(i=>i.id===w.state.id),list=now.transforms,i=Number(b.dataset.i);
    if(b.dataset.x==='drop')list.splice(i,1);else{const j=i+(b.dataset.x==='up'?-1:1);[list[i],list[j]]=[list[j],list[i]]}
    if(!list.length)delete now.transforms;
    redraw();
  };
};

/* ---------- 데이터 입력 양식 ---------- */
let formSelected='',repeatInput=false;
const formShown=()=>$('#center').classList.contains('form');
function inputControl(f,value){
  const attr=`data-in="${esc(f.name)}" aria-label="${esc(f.label||f.name)}"`;
  if(f.type==='list')return `<select ${attr}><option value="">고르세요</option>${opt(f.options.map(v=>[v,v]),value)}</select>`;
  if(f.type==='check')return `<input type="checkbox" ${attr} ${value==='Y'?'checked':''}>`;
  return `<input type="${f.type==='date'?'date':'text'}" ${f.type==='number'?'inputmode="decimal"':''} ${attr} value="${esc(value)}" maxlength="500">`;
}
const controlLine=f=>`<label class="${f.type==='check'?'check':''}"><span>${esc(f.label||f.name)}${f.required?' <em>*</em>':''}</span>${inputControl(f,formValue(f.name))}</label>`;
/* 이름을 바꾸면 그 이름을 쓰는 원본·계산식·조건도 함께 바꾼다 */
function renameControl(from,to){
  const swap=text=>String(text).split(`{{입력:${from}}}`).join(`{{입력:${to}}}`).split(`[입력:${from}]`).join(`[입력:${to}]`);
  const walk=r=>{if(r.rules)r.rules.forEach(walk);else if(r.field===`입력:${from}`)r.field=`입력:${to}`};
  for(const it of doc.items){it.content=swap(it.content);if(it.when?.mode==='rules')walk(it.when);if(it.when?.mode==='expr')it.when.expr=swap(it.when.expr)}
}
function renderForm(){
  const list=formFields(),f=list.find(x=>x.id===formSelected)||list[0];formSelected=f?.id||'';
  $('#formView').innerHTML=`<div class="form-add"><h4>입력 칸 추가</h4>${CONTROL_TYPES.map(([t,n])=>`<button type="button" class="wide" data-newcontrol="${t}">+ ${n}</button>`).join('')}<h4>개체에서</h4><button type="button" class="wide" data-form="auto">개체에서 자동 만들기</button><button type="button" class="wide" data-form="wrap">선택 개체를 입력 칸으로</button></div>
  <div class="form-paper"><h3>라벨 인쇄 입력</h3>${list.map(x=>`<div class="control ${x.id===formSelected?'active':''}" data-control="${esc(x.id)}">${controlLine(x)}</div>`).join('')||'<p>왼쪽에서 입력 칸을 추가하세요. 인쇄할 때 이 화면이 먼저 뜹니다.</p>'}${list.length?'<button type="button" class="wide primary" data-form="run">인쇄할 때 모습 보기</button>':''}<div class="label-preview">${labelSVG()}</div></div>
  <div class="form-props">${f?`<h4>칸 속성</h4><label>화면에 보일 질문<input data-c="label" value="${esc(f.label)}" maxlength="100"></label><label>이름 (연결에 씀)<input data-c="name" value="${esc(f.name)}" maxlength="60"></label><label>종류<select data-c="type">${opt(CONTROL_TYPES,f.type)}</select></label>${f.type==='list'?`<label>목록 (한 줄에 하나)<textarea data-c="options" rows="4">${esc(f.options.join('\n'))}</textarea></label>`:''}<label>기본값${f.type==='date'?' (오늘 또는 2026-01-31)':f.type==='check'?' (체크하려면 Y)':''}<input data-c="default" value="${esc(f.default)}" maxlength="200"></label><label class="check"><input type="checkbox" data-c="required" ${f.required?'checked':''}>꼭 입력해야 함</label><label class="check"><input type="checkbox" data-c="remember" ${f.remember?'checked':''}>지난 입력값 기억</label><div class="buttons"><button type="button" data-form="up">위로</button><button type="button" data-form="down">아래로</button><button type="button" data-form="remove">빼기</button></div><button type="button" class="wide" data-form="place">이 값을 라벨에 글자로 넣기</button>`:''}</div>`;
  icons();
}
function showForm(on){
  $('#center').classList.toggle('form',on);$('#formView').hidden=!on;
  $$('#viewtabs [data-action]').forEach(b=>b.classList.toggle('active',b.dataset.action===(on?'formView':'designView')));
  if(on)renderForm();else fitCanvas();
}
const editForm=change=>{checkpoint();const fields=structuredClone(formFields());change(fields);doc.form={fields};changed()};
$('#formView').addEventListener('click',e=>{
  const add=e.target.closest('[data-newcontrol]')?.dataset.newcontrol;
  if(add){const c=newControl(add);formSelected=c.id;return editForm(list=>list.push(c))}
  const cmd=e.target.closest('[data-form]')?.dataset.form;
  if(cmd){
    const i=formFields().findIndex(f=>f.id===formSelected);
    if(cmd==='run')return openInput();
    if(cmd==='auto'){checkpoint();const n=createMissingControls();if(!n)history.pop();changed();return toast(n?`입력 칸 ${n}개를 만들었습니다.`:'개체에서 쓰는 입력 칸이 이미 모두 있습니다.')}
    if(cmd==='wrap'){
      const items=doc.items.filter(x=>selected.includes(x.id)&&(x.type==='text'||x.type==='barcode'||x.type==='qrcode')&&!x.content.includes('{{'));
      if(!items.length)return toast('고정 글자가 든 개체를 먼저 선택하세요.');
      checkpoint();for(const it of items){const c=newControl('text');c.default=it.content.slice(0,500);doc.form={fields:[...formFields(),c]};it.content=`{{입력:${c.name}}}`;formSelected=c.id}return changed();
    }
    if(i<0)return;
    if(cmd==='place')return insertContent(`{{입력:${formFields()[i].name}}}`);
    if(cmd==='remove')return editForm(list=>list.splice(i,1));
    const j=i+(cmd==='up'?-1:1);if(j>=0&&j<formFields().length)editForm(list=>{[list[i],list[j]]=[list[j],list[i]]});
    return;
  }
  const control=e.target.closest('[data-control]')?.dataset.control;
  if(control&&control!==formSelected){formSelected=control;renderForm()}
});
$('#formView').addEventListener('change',e=>{
  const el=e.target;
  if(el.dataset.in!==undefined){setFormValue(el.dataset.in,el.type==='checkbox'?(el.checked?'Y':'N'):el.value);return renderAll()}
  const key=el.dataset.c;if(!key)return;
  const i=formFields().findIndex(f=>f.id===formSelected);if(i<0)return;
  if(key==='name'){
    const name=el.value.replace(/[{}\[\]]/g,'').trim().slice(0,60),old=formFields()[i].name;
    if(!name||formFields().some((f,k)=>k!==i&&f.name===name)){toast('비었거나 이미 있는 이름입니다.');return renderForm()}
    return editForm(list=>{renameControl(old,name);if(list[i].label===old)list[i].label=name;list[i].name=name});
  }
  delete formValues[formKey(formFields()[i].name)];
  editForm(list=>{list[i][key]=key==='required'||key==='remember'?el.checked:key==='options'?el.value.split('\n').map(v=>v.trim()).filter(Boolean).slice(0,100):el.value;if(key==='type'){list[i].default=el.value==='date'?'오늘':'';if(el.value==='list'&&!list[i].options.length)list[i].options=['항목1','항목2']}});
});
/* 인쇄할 때 입력 창 */
let basePrint=null;
function openInput(){
  if(!formFields().length)return toast('입력 칸이 없습니다.');
  const problems=()=>[...missingInputs().map(f=>`「${f.label||f.name}」 칸을 입력하세요`),...invalidInputs().map(f=>`「${f.label||f.name}」 값의 모양이 맞지 않습니다`)];
  const refresh=w=>{const p=problems();w.$('.input-problems').innerHTML=p.map(esc).join('<br>');w.$('#inputPrint').disabled=!!p.length};
  const w=openWindow({title:'데이터 입력 · 인쇄 전에 확인',className:'small input',restore:false,
    render:main=>{main.innerHTML=`${formFields().map(controlLine).join('')}<p class="input-problems bad"></p><label class="check"><input type="checkbox" id="repeatInput" ${repeatInput?'checked':''}>인쇄한 뒤 이 창 다시 열기</label>`},
    foot:()=>'<button type="button" data-win="cancel">취소</button><span></span><button type="button" data-win="see">미리보기</button><button type="button" class="primary" data-win="go" id="inputPrint">인쇄</button>',
    command:(cmd,w)=>{
      if(cmd==='see'){w.close(true);return showPreview()}
      if(cmd==='go'&&!problems().length){w.close(true);pv=null;basePrint()}
    },
    change:(e,w)=>{if(e.target.id==='repeatInput')repeatInput=e.target.checked}});
  const input=e=>{const el=e.target;if(el.dataset.in===undefined)return;setFormValue(el.dataset.in,el.type==='checkbox'?(el.checked?'Y':'N'):el.value);refresh(w)};
  w.el.addEventListener('input',input);w.el.addEventListener('change',input);
  w.el.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();w.$('#inputPrint').click()}});
  refresh(w);
}

/* ---------- 인쇄 이력 · 재인쇄 (이 기기에만, 데이터 값은 저장하지 않음) ---------- */
const HISTORY_MAX=50;
function printSignature(){
  const s=doc.serial,p=doc.paper;
  const text=JSON.stringify([doc.items.map(({id,group,...rest})=>rest),doc.rows,doc.map||null,[s.prefix,s.suffix,s.step,s.digits,s.dir,s.chars,s.event,s.every,s.per,s.reset,s.limit,s.field,s.perLabel],[p.w,p.h,p.mode,p.shape],formFields().map(f=>formValue(f.name))]);
  let hash=2166136261;for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
  return `${text.length}:${hash>>>0}`;
}
function recordHistory(list,cell,how){
  if(!prefs.history||!list.length)return;
  const serial=serialInUse()?[list[0],list[list.length-1]].map(([index,seq])=>serialFormat(serialValue(seq??index))):null;
  const entry={at:Date.now(),name:doc.name,count:list.length,rows:doc.rows.length?new Set(list.map(j=>j[0])).size:0,serial,how,sig:printSignature(),start:doc.serial.start,cell,jobs:list.map(([index,seq])=>[index,seq??index])};
  writeList('labelpos.history',[entry,...readList('labelpos.history')].slice(0,HISTORY_MAX));
}
const canReprint=e=>e.name===doc.name&&e.sig===printSignature()&&Array.isArray(e.jobs)&&e.jobs.length<=1000;
function reprint(entry){
  if(!canReprint(entry))return toast('지금 라벨·데이터가 그때와 달라 다시 인쇄할 수 없습니다.');
  if(window.printHost)return window.printHost.reprint(entry);
  const keep=doc.serial.start;doc.serial.start=entry.start;
  try{doPrint(entry.jobs.map(([index,seq],k)=>({row:doc.rows[index]||{},index,seq,label:k+1,total:entry.jobs.length})),entry.cell||1,{reprint:true})}
  finally{doc.serial.start=keep}
}
const basePrintSend=doPrint;
doPrint=function(jobs,startCell,options={}){
  const ok=basePrintSend(jobs,startCell,options);
  if(ok&&!options.marks&&!options.reprint){recordHistory(jobs.map(j=>[j.index,j.seq]),startCell,'인쇄 창으로 보냄');if(repeatInput&&formFields().length)setTimeout(openInput,300)}
  return ok;
};
function openHistory(){
  openWindow({title:'인쇄 이력',className:'history',restore:false,
    render:main=>{
      const list=readList('labelpos.history');
      main.innerHTML=`<p>이 기기에만 최근 ${HISTORY_MAX}건을 남깁니다. 데이터 값은 저장하지 않으므로, 다시 인쇄는 그때와 같은 라벨·데이터가 열려 있을 때만 됩니다. 오늘 날짜 같은 값은 다시 인쇄하는 날로 나옵니다.</p>${list.length?`<table class="fields"><tr><th>날짜</th><th>라벨 이름</th><th>매수</th><th>줄</th><th>번호 범위</th><th>상태</th><th></th></tr>${list.map((e,i)=>`<tr><td>${esc(new Date(e.at).toLocaleString('ko-KR'))}</td><td>${esc(e.name)}</td><td>${Number(e.count).toLocaleString()}장</td><td>${e.rows||'-'}</td><td>${e.serial?`${esc(e.serial[0])} ~ ${esc(e.serial[1])}`:'-'}</td><td>${esc(e.how)}</td><td><button type="button" data-win="again" data-i="${i}" ${canReprint(e)?'':'disabled title="지금 라벨·데이터가 그때와 다릅니다"'}>다시 인쇄</button> <button type="button" data-win="remove" data-i="${i}">지우기</button></td></tr>`).join('')}</table>`:'<p>인쇄한 기록이 없습니다.</p>'}`;
    },
    foot:()=>'<button type="button" data-win="clear">모두 지우기</button><span></span><button type="button" class="primary" data-win="cancel">닫기</button>',
    command:(cmd,w,t)=>{
      const list=readList('labelpos.history'),i=Number(t.dataset.i);
      if(cmd==='again'){const entry=list[i];w.close(true);return reprint(entry)}
      if(cmd==='remove'){list.splice(i,1);writeList('labelpos.history',list)}
      else if(cmd==='clear'){if(!confirm('인쇄 이력을 모두 지울까요?'))return;writeList('labelpos.history',[])}
      w.draw();
    }});
}

/* ---------- 구성 요소 (이 기기에 저장) ---------- */
const savedParts=()=>readList('labelpos.parts');
function savePart(){
  const items=doc.items.filter(i=>selected.includes(i.id));
  if(!items.length)return toast('저장할 개체를 먼저 선택하세요.');
  const name=prompt('구성 요소 이름',items.length>1?'묶음':typeNames[items[0].type]);
  if(!name?.trim())return;
  const x=Math.min(...items.map(i=>i.x)),y=Math.min(...items.map(i=>i.y));
  if(writeList('labelpos.parts',[{name:name.trim().slice(0,60),items:items.map(i=>({...i,x:mm(i.x-x),y:mm(i.y-y)}))},...savedParts()].slice(0,30))){ui.tab='parts';renderShell();toast('구성 요소를 이 기기에 저장했습니다.')}
}
function insertPart(index,x=3,y=3){
  const part=savedParts()[index];if(!part)return;
  try{
    const items=validateDoc({version:1,paper:{...doc.paper},items:structuredClone(part.items),rows:[]}).items;
    const group=items.length>1?uid():undefined;
    checkpoint();for(const it of items){it.x=mm(it.x+x);it.y=mm(it.y+y);if(group)it.group=group;else delete it.group}
    doc.items.push(...items);selected=items.map(i=>i.id);changed();
  }catch(e){toast('구성 요소를 넣지 못했습니다: '+e.message)}
}
document.addEventListener('click',e=>{
  const part=e.target.closest('[data-part]')?.dataset.part;if(part!==undefined)return insertPart(Number(part));
  const drop=e.target.closest('[data-partdrop]')?.dataset.partdrop;
  if(drop!==undefined&&confirm('저장한 구성 요소를 지울까요?')){const list=savedParts();list.splice(Number(drop),1);writeList('labelpos.parts',list);renderShell()}
});
$('#tabBody').addEventListener('dragstart',e=>{const part=e.target.closest('[data-part]')?.dataset.part;if(part!==undefined)e.dataTransfer.setData('text/x-labelpos-part',part)});
$('#stage').addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('text/x-labelpos-part'))e.preventDefault()});
$('#stage').addEventListener('drop',e=>{const part=e.dataTransfer.getData('text/x-labelpos-part');if(part==='')return;e.preventDefault();const p=svgPoint(e);insertPart(Number(part),mm(p.x),mm(p.y))});

/* ---------- 최근 라벨 · 닫기 · 문서 속성 ---------- */
let savedState=snapshot();
function rememberRecent(){
  const list=readList('labelpos.projects').filter(p=>p.name!==doc.name);
  writeList('labelpos.projects',[{name:doc.name,time:Date.now(),doc},...list].slice(0,20));
}
const baseAfterOpen=afterOpen;
afterOpen=function(){formValues={};savedState=snapshot();rememberRecent();baseAfterOpen()};
const baseRenderHome=renderHome;
renderHome=function(){
  baseRenderHome();
  const list=readList('labelpos.projects').slice(0,5);
  if(list.length)$('#resume').insertAdjacentHTML('beforeend',`<div class="recent"><small>최근 라벨</small>${list.map((p,i)=>`<button type="button" data-loadsaved="${i}">${esc(p.name)}<span>${esc(new Date(p.time).toLocaleDateString('ko-KR'))}</span></button>`).join('')}</div>`);
};
const baseSave=actions.save;
function closeDoc(){
  if(snapshot()!==savedState&&!confirm('저장하지 않은 내용이 있을 수 있습니다. 닫고 빈 라벨로 시작할까요? (실행 취소로 되돌릴 수 있습니다)'))return;
  checkpoint();doc=makeTemplate('blank');selected=[];rowIndex=0;pv=null;formValues={};savedState=snapshot();showForm(false);changed();
}
function openDocProps(){
  openWindow({title:'문서 속성',className:'small',
    render:main=>{const m=doc.meta||{};main.innerHTML=`${F.text('name','라벨 이름',doc.name)}<label>작성자<input type="text" data-k="author" maxlength="100" value="${esc(m.author||'')}"></label><label>메모<textarea data-k="memo" rows="4" maxlength="1000">${esc(m.memo||'')}</textarea></label><dl><dt>크기</dt><dd>${doc.paper.w} × ${doc.paper.h} mm · ${doc.paper.dpi} dpi</dd><dt>개체</dt><dd>${doc.items.length}개</dd><dt>데이터</dt><dd>${doc.rows.length.toLocaleString()}줄</dd></dl>`},
    change:e=>{
      const key=e.target.dataset.k;if(!key)return;
      if(key==='name')doc.name=e.target.value.trim().slice(0,100)||doc.name;
      else doc.meta={memo:'',author:'',...doc.meta,[key]:e.target.value.slice(0,key==='memo'?1000:100)};
    }});
}

/* ---------- 연결 ---------- */
const baseShell=renderShell;
renderShell=function(){
  baseShell();
  $('#tabs').insertAdjacentHTML('beforeend',`<button class="fold" data-action="toggleToolbox" title="도구 상자 접기" aria-label="도구 상자 접기">«</button>`);
  $('#inspector').insertAdjacentHTML('afterbegin',`<button class="fold right" data-action="toggleInspector" title="빠른 속성 접기" aria-label="빠른 속성 접기">»</button>`);
  $('#openToolbox').hidden=ui.toolbox;$('#openInspector').hidden=ui.inspector;
  if(formShown()){renderForm();icons()}
};
$('#canvasHead').insertAdjacentHTML('afterbegin','<button id="openToolbox" data-action="toggleToolbox" hidden>도구 상자 »</button>');
$('#canvasHead').insertAdjacentHTML('beforeend','<button id="openInspector" data-action="toggleInspector" hidden>« 빠른 속성</button>');
basePrint=actions.print;
Object.assign(actions,{
  print:()=>formFields().length?openInput():basePrint(),
  condition:()=>openCondition(),formView:()=>{if(document.body.dataset.view!=='edit')showView('edit');showForm(!formShown())},designView:()=>showForm(false),
  inputWindow:openInput,printLog:openHistory,savePart,closeDoc,docProps:openDocProps,prefs:openPrefs,
  save:()=>{baseSave();savedState=snapshot()},
});
const basePreviewRender=renderPreview;
renderPreview=function(){
  basePreviewRender();
  if(formFields().length){$('#previewSide').insertAdjacentHTML('afterbegin','<button type="button" class="outline" id="previewInput">입력 값 바꾸기</button>');$('#previewInput').onclick=openInput}
};
startPro();
