// Shared public and admin controls. Only static templates use innerHTML.
(() => {
  const mark = '<img src="assets/coach-kazu-favicon.webp?v=3" alt=""><span>COACH KAZU</span>';
  function panel(title, kind) {
    const d=document.createElement('dialog');
    d.className='ck-panel '+kind;
    d.setAttribute('aria-label',title);
    d.innerHTML='<header>'+mark+'<button type="button" aria-label="Close">×</button></header><h2></h2>';
    d.querySelector('h2').textContent=title;
    d.querySelector('button').onclick=()=>d.close();
    d.addEventListener('click',e=>{
      if(e.target!==d)return;
      const r=d.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
    });
    d.addEventListener('close',()=>d.remove(),{once:true});
    document.body.append(d);
    return d;
  }
  function button(parent,label,style,action){
    const b=document.createElement('button');
    b.type='button';b.className=style;b.textContent=label;b.onclick=action;
    parent.append(b);return b;
  }
  function ask(message,action='Continue',keep='Go back',rows=[],kind='danger'){
    return new Promise(resolve=>{
      const d=panel(action+'?',kind);
      const body=document.createElement('p');body.textContent=message;d.append(body);
      if(rows.length){
        const dl=document.createElement('dl');
        for(const [key,value] of rows){
          const dt=document.createElement('dt'),dd=document.createElement('dd');
          dt.textContent=key;dd.textContent=value||'—';dl.append(dt,dd);
        }
        d.append(dl);
      }
      const footer=document.createElement('footer');d.append(footer);
      button(footer,keep,'secondary',()=>d.close()).autofocus=true;
      button(footer,action,'primary',()=>d.close('approved'));
      d.addEventListener('close',()=>resolve(d.returnValue==='approved'),{once:true});
      d.showModal();
    });
  }
  function notice(message,success=false){
    const d=panel(success?'Request sent':'Check details',success?'success':'warning');
    const p=document.createElement('p');p.textContent=message;d.append(p);
    button(d,'Got it','primary',()=>d.close()).autofocus=true;
    d.showModal();
  }
  function invalid(field,message){
    if(!field)return notice(message);
    const old=document.getElementById('ck-error');
    old?.remove();
    const el=document.createElement('div');
    el.id='ck-error';el.setAttribute('role','alert');el.textContent=message;
    field.after(el);
    const clear=()=>{el.remove();field.removeEventListener('input',clear);field.removeEventListener('change',clear);field.removeEventListener('click',clear)};
    for(const event of ['input','change','click'])field.addEventListener(event,clear);
    if(!field.matches('input,select,textarea'))field.tabIndex=-1;
    field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
  }
  window.KazuUI={ask,notice,invalid};
  document.addEventListener("DOMContentLoaded",()=>{
    const toast=document.getElementById("toast");
    if(!toast?.showPopover)return;
    toast.popover="manual";
    new MutationObserver(()=>{
      if(toast.classList.contains("show")){
        if(!toast.matches(":popover-open"))toast.showPopover();
      }else if(toast.matches(":popover-open"))toast.hidePopover();
    }).observe(toast,{attributes:true,attributeFilter:["class"]});
  });
  document.addEventListener('invalid',e=>{
    const field=e.target;
    if(!field.getClientRects().length)return;
    e.preventDefault();
    if(field.form && field.form.querySelector(':invalid')!==field)return;
    invalid(field,field.validationMessage);
  },true);

  const titles={players:'Number of players',goal:'Coaching goal',court:'Select court',testimonialRating:'Your rating',manualBookingStart:'Start time',manualBookingEnd:'End time',editBookingStart:'Start time',editBookingEnd:'End time',postPlayerSelect:'Select player',manualBookingClient:'Select client'};
  function choose(s){
    if(document.querySelector('.ck-options[open]'))return;
    const label=s.labels?.[0];
    const title=titles[s.id]||s.getAttribute('aria-label')||
      (label && [...label.childNodes].find(n=>n.nodeType===3 && n.textContent.trim())?.textContent.trim())||
      s.id.replace(/([A-Z])/g,' $1').trim()||'Select an option';
    const d=panel(title,'ck-options');
    const grid=document.createElement('div');grid.className='ck-list';
    if(/Start|End|Players|Rating|^players$/.test(s.id))grid.classList.add('compact');
    if(s.options.length>14 && !grid.classList.contains('compact')){
      const search=document.createElement('input');
      search.type='search';search.placeholder='Search options';search.setAttribute('aria-label','Search options');
      search.oninput=()=>{for(const b of grid.children)b.hidden=!b.textContent.toLowerCase().includes(search.value.trim().toLowerCase())};
      d.append(search);
    }
    d.append(grid);
    for(const o of s.options){
      if(o.hidden)continue;
      const b=button(grid,o.label||'None','',()=>{
        d.close();
        if(!s.contains(o)||s.disabled||o.matches(':disabled')||o.selected)return;
        s.selectedIndex=o.index;
        for(const type of ['input','change'])s.dispatchEvent(new Event(type,{bubbles:true}));
      });
      b.disabled=o.matches(':disabled');
      b.setAttribute('aria-pressed',String(o.selected));
    }
    if(!grid.children.length)grid.textContent='No options available';
    s.focus({preventScroll:true});d.showModal();
    grid.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
  function intercept(e){
    const s=e.target;
    if(!s.matches?.('select:enabled:not([multiple])')||s.size>1)return;
    if(e.type==='keydown'&&!['Enter',' ','ArrowDown','ArrowUp','F4'].includes(e.key))return;
    if(e.button>0)return;
    e.preventDefault();
    if(e.type!=='mousedown')choose(s);
  }
  for(const t of ['mousedown','click','keydown'])document.addEventListener(t,intercept,true);
})();
