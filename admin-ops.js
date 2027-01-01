(() => {
const URL='https://vqtrpvtedhhekdrmktgq.supabase.co',KEY='sb_publishable_Ywa22K1DwZfDHMDwXDYU6A_dRvRUHjo';
const db=window.coachKazuDb||(window.coachKazuDb=window.supabase.createClient(URL,KEY)),$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
let reportRows=[],reportTipRows=[],tipHistoryExpanded=false,tipEditRowId=null,tipEditBusy=false,confirmationBlob=null,confirmationBooking=null,notifyTimer=null,notifyRequestSeq=0;
const money=n=>'₱'+Number(n||0).toLocaleString('en-PH',{maximumFractionDigits:0});
const pad=n=>String(n).padStart(2,'0'),ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const hour=h=>`${h%12||12}:00 ${h<12?'AM':'PM'}`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){const t=$('#toast');if(!t)return KazuUI.notice(msg);t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3000)}
function freshBookingLink(){
  const u=new URL('./',location.href);
  u.search='';
  u.searchParams.set('live',Date.now().toString(36));
  u.hash='booking';
  return u.toString();
}
async function shareFreshBookingLink(){
  const url=freshBookingLink();
  if(navigator.share){
    try{
      await navigator.share({
        title:'Coach Kazu Pickleball Coaching',
        text:'Check Coach Kazu’s live coaching schedule and send your booking request:',
        url
      });
      return;
    }catch(e){
      if(e?.name==='AbortError')return;
    }
  }
  try{
    await navigator.clipboard.writeText(url);
    toast('Fresh booking link copied. Send this link in Messenger.');
  }catch{
    const ta=document.createElement('textarea');
    ta.value=url;ta.style.position='fixed';ta.style.opacity='0';
    document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();
    toast('Fresh booking link copied. Send this link in Messenger.');
  }
}
function today(){return ymd(new Date())}
function firstOfMonth(){const d=new Date();return ymd(new Date(d.getFullYear(),d.getMonth(),1))}
function lastOfMonth(){const d=new Date();return ymd(new Date(d.getFullYear(),d.getMonth()+1,0))}
function currentWeekRange(){const d=new Date(),day=d.getDay(),diff=day===0?-6:1-day,m=new Date(d);m.setDate(d.getDate()+diff);const s=new Date(m),e=new Date(m);e.setDate(s.getDate()+6);return [ymd(s),ymd(e)]}
function prettyDate(s){return new Date(s+'T12:00:00').toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'})}
function sessionSizeLabel(n){n=Number(n||1);return n===1?'1-on-1':`+${n-1} (${n} pax)`}
function paymentState(row){
  if(row.paid<=0)return 'unpaid';
  if(row.paid+0.001<row.total)return 'partial';
  return 'paid';
}
function isAdvance(row){return row.paid>0&&row.session_status!=='completed'}
function inquiryRequestMetaOps(i){
  const src=String(i?.source_text||'');
  const ref=(src.match(/^Request Ref:\s*(.+)$/mi)||[])[1]?.trim()||null;
  const version=Number((src.match(/^Request Version:\s*(\d+)$/mi)||[])[1]||0);
  return {ref,version};
}
function latestInquiryVersionsOps(rows){
  const keep=new Map(),plain=[];
  for(const row of (rows||[])){
    const meta=inquiryRequestMetaOps(row);
    if(!meta.ref){plain.push(row);continue}
    const prev=keep.get(meta.ref),prevMeta=prev?inquiryRequestMetaOps(prev):null;
    if(!prev||meta.version>(prevMeta?.version||0)||(meta.version===(prevMeta?.version||0)&&String(row.created_at||'')>String(prev.created_at||'')))keep.set(meta.ref,row);
  }
  return [...plain,...keep.values()].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
}
function reportFilterMatch(row,filter){
  const state=paymentState(row);
  if(filter==='all')return true;
  if(filter==='paid')return state==='paid';
  if(filter==='unpaid')return state==='unpaid';
  if(filter==='partial')return state==='partial';
  if(filter==='advance')return isAdvance(row);
  if(filter==='completed_due')return row.session_status==='completed'&&row.balance>0;
  return true;
}
function wireAdminMenu(){
  const btn=$('#adminMenuBtn'),drawer=$('#adminNav'),backdrop=$('#adminNavBackdrop');
  if(!btn||!drawer)return;
  const close=()=>{drawer.classList.remove('open');backdrop?.classList.remove('open');btn.setAttribute('aria-expanded','false')};
  btn.onclick=()=>{const on=!drawer.classList.contains('open');drawer.classList.toggle('open',on);backdrop?.classList.toggle('open',on);btn.setAttribute('aria-expanded',String(on))};
  backdrop?.addEventListener('click',close);
  drawer.querySelectorAll('a').forEach(a=>a.addEventListener('click',close));
}
async function loadNotifications(){
  const bell=$('#adminNotifyBtn'),badge=$('#adminNotifyBadge'),list=$('#adminNotifyList');
  if(!bell||!list)return;
  const requestId=++notifyRequestSeq;
  try{
    const {data:{session}}=await db.auth.getSession();
    if(!session||requestId!==notifyRequestSeq)return;
    const [{data:inq,error:ie},{data:completed,error:be}]=await Promise.all([
      db.from('inquiries').select('id,client_name,preferred_date,start_hour,end_hour,created_at,source_text,status').in('status',['new','waiting','tentative']).order('created_at',{ascending:false}).limit(60),
      db.from('bookings').select('id,client_name,session_date,start_hour,end_hour,total_amount,session_status').eq('status','confirmed').eq('session_status','completed').order('session_date',{ascending:false}).limit(80)
    ]);
    if(ie)throw ie;if(be)throw be;
    if(requestId!==notifyRequestSeq)return;
    const latestInq=latestInquiryVersionsOps(inq||[]);
    const ids=(completed||[]).map(x=>x.id);
    const paidMap=new Map();
    if(ids.length){
      const {data:p,error:pe}=await db.from('booking_payments').select('booking_id,amount').in('booking_id',ids);
      if(pe)throw pe;
      (p||[]).forEach(x=>paidMap.set(x.booking_id,(paidMap.get(x.booking_id)||0)+Number(x.amount||0)));
    }
    const unpaid=(completed||[]).map(b=>({...b,paid:paidMap.get(b.id)||0})).filter(b=>Number(b.total_amount||0)-b.paid>0.001);
    const total=latestInq.length+unpaid.length;
    badge.textContent=String(total);
    badge.classList.toggle('hidden-badge',total===0);
    const parts=[];
    if(latestInq.length){
      parts.push(`<div class="notify-group"><h4>New inquiries <span>${latestInq.length}</span></h4>${latestInq.slice(0,6).map(x=>`<a href="#inquiriesSection"><strong>${esc(x.client_name)}</strong><small>${esc(x.preferred_date||'No date')} • ${x.start_hour==null?'No time':hour(x.start_hour)+'–'+hour(x.end_hour)}</small></a>`).join('')}</div>`);
    }
    if(unpaid.length){
      parts.push(`<div class="notify-group"><h4>Completed • payment pending <span>${unpaid.length}</span></h4>${unpaid.slice(0,6).map(x=>`<a href="#" data-payment-notify="${x.id}"><strong>${esc(x.client_name)}</strong><small>${esc(x.session_date)} • ${money(Number(x.total_amount||0)-x.paid)} due</small></a>`).join('')}</div>`);
    }
    list.innerHTML=parts.length?parts.join(''):'<div class="notify-empty">No items need attention.</div>';
    $('#attentionCompletedDue').textContent=String(unpaid.length);
    $('#attentionPanel')?.classList.toggle('has-alerts',total>0);
  }catch(e){console.warn(e);list.innerHTML='<div class="notify-empty">Could not refresh notifications.</div>'}
}
function focusPaymentDue(id){
  const todayCard=document.querySelector(`#todayBookings #booking-card-${CSS.escape(String(id))}`);
  const followupCard=document.getElementById(`payment-followup-${id}`);
  if(followupCard?.classList.contains('list-preview-hidden')){
    document.getElementById('togglePaymentFollowups')?.click();
  }
  const target=todayCard||followupCard;
  if(!target){
    document.getElementById('paymentFollowupSection')?.scrollIntoView({behavior:'smooth',block:'start'});
    return;
  }
  target.classList.remove('attention-highlight');
  void target.offsetWidth;
  target.classList.add('attention-highlight');
  target.scrollIntoView({behavior:'smooth',block:'center'});
  setTimeout(()=>target.classList.remove('attention-highlight'),2600);
}
function wireNotifications(){
  const btn=$('#adminNotifyBtn'),panel=$('#adminNotifyPanel');
  if(!btn||!panel)return;
  btn.addEventListener('click',e=>{e.stopPropagation();panel.classList.toggle('open')});
  panel.addEventListener('click',e=>{
    const payment=e.target.closest('[data-payment-notify]');
    if(!payment)return;
    e.preventDefault();
    panel.classList.remove('open');
    focusPaymentDue(payment.dataset.paymentNotify);
  });
  document.addEventListener('click',e=>{if(!e.target.closest('#adminNotifyWrap'))panel.classList.remove('open')});
  loadNotifications();
  notifyTimer=setInterval(loadNotifications,60000);
}
function fitText(ctx,text,max,start,min=26){let s=start;while(s>min){ctx.font=`900 ${s}px Arial`;if(ctx.measureText(text).width<=max)return s;s-=2}return min}
function rounded(ctx,x,y,w,h,r){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else{ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r)}ctx.closePath()}
function canvasToBlob(canvas){return new Promise((resolve,reject)=>{if(canvas.toBlob){canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not prepare the PNG image.')),'image/png',1);return}try{const data=canvas.toDataURL('image/png'),bin=atob(data.split(',')[1]),arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);resolve(new Blob([arr],{type:'image/png'}))}catch(e){reject(e)}})}
async function openConfirmationCard(id){
  try{
    // The client confirmation must use the same court-inclusive amount as the admin booking card.
    // Tips and private coaching profit are intentionally excluded from this client-facing PNG.
    const [{data:b,error:be},{data:p,error:pe}]=await Promise.all([
      db.from('bookings').select('*').eq('id',id).maybeSingle(),
      db.from('booking_payments').select('amount,court_amount').eq('booking_id',id)
    ]);
    if(be)throw be;if(pe)throw pe;
    if(!b)throw new Error('This booking is no longer in the database. Refresh the admin dashboard and try again.');
    confirmationBooking=b;
    const pngMoney=n=>'₱'+Number(n||0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
    const coachingFee=Number(b.total_amount||0);
    const courtIncluded=b.court_paid_by_coach===true&&b.court_charge_client===true;
    const courtFee=courtIncluded?Number(b.court_paid_amount||0):0;
    const totalDue=coachingFee+courtFee;
    const paid=(p||[]).reduce((sum,x)=>sum+Number(x.amount||0)+Number(x.court_amount||0),0);
    const balance=Math.max(0,totalDue-paid);
    const courtDisplay=courtIncluded?pngMoney(courtFee):(b.court_paid_by_coach?'No charge (covered by Coach)':'Not included');
    const canvas=$('#bookingConfirmationCanvas'),ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('This browser could not prepare the PNG preview.');
    ctx.textAlign='left';
    ctx.clearRect(0,0,1080,1350);ctx.fillStyle='#070707';ctx.fillRect(0,0,1080,1350);
    const gradient=ctx.createLinearGradient(0,0,1080,1350);
    gradient.addColorStop(0,'rgba(255,214,0,.2)');gradient.addColorStop(.42,'rgba(255,214,0,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,1350);
    ctx.fillStyle='#FFD600';ctx.fillRect(0,0,1080,18);
    try{
      const wordmark=new Image(),brandIcon=new Image();
      wordmark.src='assets/coach-kazu-wordmark.webp?v=3';
      brandIcon.src='assets/coach-kazu-favicon.webp?v=3';
      await Promise.all([wordmark.decode(),brandIcon.decode()]);
      const ws=Math.min(370/wordmark.naturalWidth,92/wordmark.naturalHeight);
      ctx.drawImage(wordmark,72,50,wordmark.naturalWidth*ws,wordmark.naturalHeight*ws);
      const is=Math.min(96/brandIcon.naturalWidth,96/brandIcon.naturalHeight);
      ctx.drawImage(brandIcon,912,46,brandIcon.naturalWidth*is,brandIcon.naturalHeight*is);
    }catch{}
    ctx.fillStyle='#FFD600';ctx.font='900 22px Arial';ctx.fillText('BOOKING CONFIRMATION',72,270);
    ctx.fillStyle='#fff';
    const name=String(b.client_name||'CLIENT').toUpperCase();
    const nameSize=fitText(ctx,name,930,62,34);
    ctx.font='900 '+nameSize+'px Arial';ctx.fillText(name,72,350,930);
    ctx.fillStyle='#aaa';ctx.font='700 22px Arial';ctx.fillText('Your coaching session is confirmed.',72,395);
    // Session details: keep the court name distinct from its rental charge.
    rounded(ctx,72,455,936,360,30);ctx.fillStyle='#111';ctx.fill();
    const rows=[
      ['DATE',new Date(b.session_date+'T12:00:00').toLocaleDateString('en-PH',{weekday:'long',month:'long',day:'numeric',year:'numeric'})],
      ['TIME',hour(b.start_hour)+' – '+hour(b.end_hour)],
      ['DURATION',(Number(b.end_hour)-Number(b.start_hour))+' hour'+(Number(b.end_hour)-Number(b.start_hour)>1?'s':'')],
      ['PLAYERS',String(b.participant_count||1)+' pax'],
      ['COURT',String(b.court_name||'Not specified')]
    ];
    let y=521;
    for(const [label,value] of rows){
      ctx.fillStyle='#999';ctx.font='800 16px Arial';ctx.fillText(label,110,y);
      ctx.fillStyle='#fff';ctx.font='900 25px Arial';ctx.fillText(String(value),330,y,635);
      y+=62;
    }
    // Clear, client-facing amount due. Never treat the whole court fee as coach income.
    rounded(ctx,72,836,936,344,26);ctx.fillStyle='#141414';ctx.fill();
    ctx.strokeStyle='rgba(255,214,0,.35)';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle='#FFD600';ctx.font='900 20px Arial';ctx.fillText('PAYMENT SUMMARY',110,880);
    function amountRow(label,value,yPosition,emphasized=false){
      ctx.textAlign='left';
      ctx.fillStyle=emphasized?'#FFD600':'#b7b7b7';
      ctx.font=emphasized?'900 22px Arial':'800 18px Arial';
      ctx.fillText(label,110,yPosition,430);
      ctx.textAlign='right';
      ctx.fillStyle=emphasized?'#FFD600':'#fff';
      ctx.font=emphasized?'900 38px Arial':'900 25px Arial';
      ctx.fillText(String(value),970,yPosition,485);
      ctx.textAlign='left';
    }
    amountRow(/ • Promo$/.test(String(b.coaching_type||''))&&coachingFee===(500+(Number(b.participant_count||1)-1)*200)*(Number(b.end_hour)-Number(b.start_hour))?'COACHING FEE (PROMO)':'COACHING FEE',pngMoney(coachingFee),930);
    amountRow('COURT RENTAL',courtDisplay,980);
    ctx.strokeStyle='#363636';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(110,1004);ctx.lineTo(970,1004);ctx.stroke();
    amountRow('TOTAL AMOUNT DUE',pngMoney(totalDue),1053,true);
    amountRow('ALREADY PAID',pngMoney(paid),1107);
    amountRow('BALANCE DUE',pngMoney(balance),1154);
    ctx.fillStyle='#FFD600';ctx.font='900 20px Arial';ctx.fillText('COACH KAZU',72,1230);
    ctx.fillStyle='#ccc';ctx.font='700 18px Arial';ctx.fillText('Pickleball Coaching • Santiago City',245,1230,760);
    ctx.fillStyle='#999';ctx.font='700 16px Arial';
    ctx.fillText('Please message Coach Kazu on Facebook for changes or questions.',72,1267,936);
    ctx.textAlign='center';ctx.fillStyle='#666';ctx.font='700 13px Arial';
    ctx.fillText('© 2026 XBALANCED DIGITAL SOLUTIONS',540,1322);
    ctx.textAlign='left';
    confirmationBlob=await canvasToBlob(canvas);
    const dialog=$('#bookingConfirmationDialog');if(dialog.open)dialog.close();dialog.showModal();
  }catch(e){toast(e.message||'Could not create confirmation card.')}
}
function opsBlobToDataUrl(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error||new Error('Could not prepare image.'));r.readAsDataURL(blob)})}
async function saveBlob(blob,name){
  if(!blob)return false;
  try{
    const dataUrl=await opsBlobToDataUrl(blob),a=document.createElement('a');
    a.href=dataUrl;
    a.download=name;
    a.rel='noopener';
    a.style.display='none';
    document.body.appendChild(a);
    a.click();
    setTimeout(()=>a.remove(),1200);
    toast('PNG download started.');
    return true;
  }catch(e){
    console.warn(e);
    toast('Direct download was blocked by this browser. Use Share instead.');
    return false;
  }
}
function wireConfirmation(){
  document.addEventListener('click',e=>{const b=e.target.closest('[data-confirmation]');if(b)openConfirmationCard(b.dataset.confirmation)});
  $('#closeBookingConfirmation')?.addEventListener('click',()=>$('#bookingConfirmationDialog').close());
  $('#closeBookingConfirmationBottom')?.addEventListener('click',()=>$('#bookingConfirmationDialog').close());
  $('#saveBookingConfirmation')?.addEventListener('click',()=>saveBlob(confirmationBlob,`coach-kazu-${String(confirmationBooking?.client_name||'client').toLowerCase().replace(/[^a-z0-9]+/g,'-')}-booking.png`));
  $('#shareBookingConfirmation')?.addEventListener('click',async()=>{
    if(!confirmationBlob)return;
    const file=new File([confirmationBlob],'coach-kazu-booking-confirmation.png',{type:'image/png'});
    if(navigator.canShare?.({files:[file]})){try{await navigator.share({title:'Coach Kazu Booking Confirmation',files:[file]});return}catch(e){if(e.name==='AbortError')return}}
    saveBlob(confirmationBlob,'coach-kazu-booking-confirmation.png');
  });
}
async function loadReport(){
  const from=$('#reportFrom').value,to=$('#reportTo').value,filter=$('#reportStatus').value;
  if(!from||!to)return toast('Select a report date range.');
  if(from>to)return toast('Start date must be before end date.');
  $('#reportTable').innerHTML='<div class="empty">Generating report…</div>';reportTipRows=[];tipHistoryExpanded=false;
  try{
    const {data:bookings,error}=await db.from('bookings').select('*').eq('status','confirmed').gte('session_date',from).lte('session_date',to).order('session_date').order('start_hour');
    if(error)throw error;
    const ids=(bookings||[]).map(x=>x.id),paidMap=new Map();
    if(ids.length){
      const {data:p,error:pe}=await db.from('booking_payments').select('booking_id,amount,paid_at,payment_method').in('booking_id',ids);
      if(pe)throw pe;
      (p||[]).forEach(x=>paidMap.set(x.booking_id,(paidMap.get(x.booking_id)||0)+Number(x.amount||0)));
    }
    reportRows=(bookings||[]).map(b=>{const total=Number(b.total_amount||0),paid=paidMap.get(b.id)||0;return {...b,total,paid,balance:Math.max(0,total-paid)}});

    const [tipsResult,receiptsResult]=await Promise.all([
      db.from('booking_payments').select('id,booking_id,amount,tip_amount,tip_payment_method,tip_received_at,note,bookings!inner(client_name,session_date,status)').gt('tip_amount',0).gte('tip_received_at',from).lte('tip_received_at',to).eq('bookings.status','confirmed').order('tip_received_at',{ascending:false}),
      db.from('booking_payments').select('amount,bookings!inner(status)').gte('paid_at',from).lte('paid_at',to).eq('bookings.status','confirmed')
    ]);
    if(tipsResult.error)throw tipsResult.error;if(receiptsResult.error)throw receiptsResult.error;
    reportTipRows=(tipsResult.data||[]).map(p=>({...p,client_name:p.bookings?.client_name||'Client',session_date:p.bookings?.session_date||'',tip_amount:Number(p.tip_amount||0)}));
    const tipsReceived=reportTipRows.reduce((sum,p)=>sum+p.tip_amount,0);
    const coachingReceived=(receiptsResult.data||[]).reduce((sum,p)=>sum+Number(p.amount||0),0);
    const all=reportRows,shown=all.filter(r=>reportFilterMatch(r,filter));
    const confirmedValue=all.reduce((s,r)=>s+r.total,0);
    const collected=all.reduce((s,r)=>s+r.paid,0);
    const earned=all.filter(r=>r.session_status==='completed').reduce((s,r)=>s+r.total,0);
    const outstanding=all.reduce((s,r)=>s+r.balance,0);
    const advance=all.filter(isAdvance).reduce((s,r)=>s+r.paid,0);
    const paidFull=all.filter(r=>paymentState(r)==='paid');
    const paidCompleted=paidFull.filter(r=>r.session_status==='completed').length;
    const prepaid=paidFull.filter(isAdvance).length;

    $('#reportConfirmedValue').textContent=money(confirmedValue);
    $('#reportCollected').textContent=money(collected);
    $('#reportEarned').textContent=money(earned);
    $('#reportOutstanding').textContent=money(outstanding);
    $('#reportAdvance').textContent=money(advance);
    $('#reportPaidBreakdown').textContent=`${paidFull.length} fully paid (${paidCompleted} completed • ${prepaid} prepaid)`;
    $('#reportRangeLabel').textContent=`${from} to ${to} • ${shown.length} of ${all.length} sessions`;
    $('#reportCoachingReceipts').textContent=money(coachingReceived);$('#reportTipTotal').textContent=money(tipsReceived);$('#reportTotalReceived').textContent=money(coachingReceived+tipsReceived);renderTipHistory();

    renderReportTable(shown);
    drawIncomeChart(all,from,to);
    drawSizeChart(all);
  }catch(e){$('#reportTable').innerHTML=`<div class="empty">${esc(e.message)}</div>`}
}
function tipFormat(v){return '₱'+Number(v||0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2})}
function renderTipHistory(){
 const rows=reportTipRows,visible=tipHistoryExpanded?rows:rows.slice(0,3);
 $('#tipHistoryCount').textContent='('+rows.length+')';$('#tipHistoryToggleWrap').hidden=rows.length<=3;$('#tipHistoryToggle').textContent=tipHistoryExpanded?'Show Less':'Show All';
 $('#tipHistoryList').innerHTML=visible.length?visible.map(r=>'<article class="tip-history-row"><div class="tip-history-details"><strong>'+esc(r.client_name)+'</strong><small>Received '+esc(r.tip_received_at||'')+' • '+esc(r.tip_payment_method||'')+' • Session '+esc(r.session_date||'')+'</small></div><div class="tip-history-amount">'+tipFormat(r.tip_amount)+'</div><button class="mini" type="button" data-tip-edit="'+esc(r.id)+'">Edit Tip</button></article>').join(''):'<div class="empty">No tips recorded in this period.</div>';
}
function openTipEdit(id){const r=reportTipRows.find(x=>String(x.id)===String(id));if(!r)return toast('Tip not found.');tipEditRowId=r.id;$('#tipEditMeta').textContent=r.client_name+' • '+r.session_date;$('#tipEditAmount').value=String(r.tip_amount);$('#tipEditMethod').value=['Cash','GCash'].includes(r.tip_payment_method)?r.tip_payment_method:'Cash';$('#tipEditDate').value=r.tip_received_at||today();$('#tipEditDialog').showModal()}
async function saveEditedTip(){
 if(tipEditBusy)return;const r=reportTipRows.find(x=>x.id===tipEditRowId);if(!r)return;
 const amount=Number($('#tipEditAmount').value),method=$('#tipEditMethod').value,date=$('#tipEditDate').value;
 if(!Number.isFinite(amount)||amount<=0||Math.abs(amount*100-Math.round(amount*100))>0.00001)return toast('Enter a valid tip.');
 if(!['Cash','GCash'].includes(method)||!/^\d{4}-\d{2}-\d{2}$/.test(date))return toast('Choose date and Cash/GCash.');
 tipEditBusy=true;$('#tipEditSave').disabled=true;$('#removeTipBtn').disabled=true;
 try{const {data,error}=await db.from('booking_payments').update({tip_amount:amount,tip_payment_method:method,tip_received_at:date}).eq('id',r.id).select('id');if(error)throw error;if(!data?.length)throw Error('Tip was not saved.');$('#tipEditDialog').close();toast('Tip updated.');window.dispatchEvent(new CustomEvent('coach:data-changed',{detail:{type:'tip',bookingId:r.booking_id}}))}
 catch(e){toast(e.message||'Update failed.')}finally{tipEditBusy=false;$('#tipEditSave').disabled=false;$('#removeTipBtn').disabled=false}
}
async function removeRecordedTip(){
 if(tipEditBusy)return;const r=reportTipRows.find(x=>x.id===tipEditRowId);if(!r||!await KazuUI.ask('Remove tip for '+r.client_name+'?', 'Remove tip', 'Keep tip'))return;
 tipEditBusy=true;$('#tipEditSave').disabled=true;$('#removeTipBtn').disabled=true;
 try{const req=Number(r.amount||0)>0?db.from('booking_payments').update({tip_amount:0,tip_payment_method:null,tip_received_at:null}).eq('id',r.id).select('id'):db.from('booking_payments').delete().eq('id',r.id).select('id');const {data,error}=await req;if(error)throw error;if(!data?.length)throw Error('Removal failed.');$('#tipEditDialog').close();toast('Tip removed.');window.dispatchEvent(new CustomEvent('coach:data-changed',{detail:{type:'tip',bookingId:r.booking_id}}))}
 catch(e){toast(e.message||'Removal failed.')}finally{tipEditBusy=false;$('#tipEditSave').disabled=false;$('#removeTipBtn').disabled=false}
}
function renderReportTable(rows){
  if(!rows.length){$('#reportTable').innerHTML='<div class="empty">No sessions match this report filter.</div>';return}
  $('#reportTable').innerHTML=`<div class="report-table-scroll"><table class="report-table"><thead><tr><th>Date</th><th>Client</th><th>Size</th><th>Session</th><th>Fee</th><th>Paid</th><th>Balance</th><th>Collection</th></tr></thead><tbody>${rows.map(r=>{
    const ps=paymentState(r),advance=isAdvance(r);
    const label=ps==='paid'?(advance?'Paid • Prepayment':r.session_status==='completed'?'Paid • Done':'Paid'):ps==='partial'?'Partial':'Not collected';
    return `<tr><td>${esc(r.session_date)}</td><td><strong>${esc(r.client_name)}</strong><small>${hour(r.start_hour)}–${hour(r.end_hour)}</small></td><td>${esc(sessionSizeLabel(r.participant_count))}</td><td><span class="report-pill ${esc(r.session_status)}">${esc(r.session_status)}</span></td><td>${money(r.total)}</td><td>${money(r.paid)}</td><td>${money(r.balance)}</td><td><span class="report-pill ${ps}">${label}</span></td></tr>`;
  }).join('')}</tbody></table></div>`;
}
function barChart(canvas,labels,values,formatter=v=>String(v)){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#0b0b0b';ctx.fillRect(0,0,w,h);
  const padL=78,padR=30,padT=30,padB=78,max=Math.max(1,...values),innerW=w-padL-padR,innerH=h-padT-padB,n=Math.max(1,labels.length),step=innerW/n,bar=Math.min(54,step*.6);
  ctx.strokeStyle='#292929';ctx.lineWidth=1;for(let i=0;i<=4;i++){const y=padT+innerH*(i/4);ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(w-padR,y);ctx.stroke()}
  values.forEach((v,i)=>{const bh=innerH*(v/max),x=padL+i*step+(step-bar)/2,y=padT+innerH-bh;ctx.fillStyle='#FFD600';ctx.fillRect(x,y,bar,bh);ctx.fillStyle='#ddd';ctx.font='700 15px Arial';ctx.textAlign='center';ctx.fillText(formatter(v),x+bar/2,Math.max(20,y-8));ctx.save();ctx.translate(x+bar/2,h-20);ctx.rotate(-.45);ctx.fillStyle='#999';ctx.font='700 13px Arial';ctx.fillText(labels[i],0,0);ctx.restore()});
  ctx.textAlign='left';
}
function drawIncomeChart(rows,from,to){
  const canvas=$('#incomeChart'),map=new Map();
  rows.forEach(r=>{if(r.session_status!=='completed')return;map.set(r.session_date,(map.get(r.session_date)||0)+r.total)});
  const dates=[...map.keys()].sort();
  if(!dates.length){
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);ctx.fillStyle='#0b0b0b';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#FFD600';ctx.font='900 54px Arial';ctx.textAlign='center';ctx.fillText('₱0',w/2,h/2-18);
    ctx.fillStyle='#999';ctx.font='700 19px Arial';ctx.fillText('No completed sessions in the selected date range.',w/2,h/2+32);
    ctx.textAlign='left';return;
  }
  barChart(canvas,dates,dates.map(d=>map.get(d)),v=>money(v));
}
function drawSizeChart(rows){
  const map=new Map();rows.forEach(r=>{const k=sessionSizeLabel(r.participant_count);map.set(k,(map.get(k)||0)+1)});
  const labels=[...map.keys()].sort((a,b)=>{const an=a==='1-on-1'?1:Number((a.match(/\((\d+)/)||[])[1]||99),bn=b==='1-on-1'?1:Number((b.match(/\((\d+)/)||[])[1]||99);return an-bn});
  barChart($('#bookingSizeChart'),labels.length?labels:['No bookings'],labels.length?labels.map(k=>map.get(k)):[0],v=>String(v));
}
function csvEscape(s){s=String(s??'');return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
function exportCsv(){
  const filter=$('#reportStatus').value,rows=reportRows.filter(r=>reportFilterMatch(r,filter));
  if(!rows.length)return toast('No report rows to export.');
  const lines=[['Date','Client','Time','Pax','Session Status','Fee','Paid','Balance','Payment Status'].join(',')];
  rows.forEach(r=>lines.push([r.session_date,r.client_name,`${hour(r.start_hour)}-${hour(r.end_hour)}`,r.participant_count,r.session_status,r.total,r.paid,r.balance,paymentState(r)].map(csvEscape).join(',')));
  const blob=new Blob([lines.join('\n')],{type:'text/csv;charset=utf-8'});saveBlob(blob,`coach-kazu-income-${$('#reportFrom').value}-to-${$('#reportTo').value}.csv`);
}
function exportTipsCsv(){
 if(!reportTipRows.length)return toast('No tips for this date range.');
 const safe=x=>{let s=String(x??'');if(/^\s*[=+\-@]/.test(s))s="'"+s;return csvEscape(s)};
 const lines=[['Received Date','Client','Session Date','Tip Amount','Tip Method','Note'].join(',')];
 reportTipRows.forEach(r=>lines.push([r.tip_received_at,r.client_name,r.session_date,r.tip_amount,r.tip_payment_method,r.note||''].map(safe).join(',')));
 saveBlob(new Blob([lines.join('\n')],{type:'text/csv;charset=utf-8'}),'coach-kazu-tips-'+$('#reportFrom').value+'-to-'+$('#reportTo').value+'.csv');
}
function setReportPeriod(period,load=true){
  const from=$('#reportFrom'),to=$('#reportTo'),custom=$('#reportCustomDates'),label=$('#reportPeriodLabel');
  if(!from||!to)return;
  let a=from.value,b=to.value,title='Custom';
  if(period==='today'){a=b=today();title='Today'}
  else if(period==='week'){[a,b]=currentWeekRange();title='This Week'}
  else if(period==='month'){a=firstOfMonth();b=lastOfMonth();title='This Month'}
  from.value=a;to.value=b;
  custom?.classList.toggle('is-hidden',period!=='custom');
  document.querySelectorAll('[data-report-period]').forEach(btn=>btn.classList.toggle('active',btn.dataset.reportPeriod===period));
  if(label)label.textContent=(period==='custom'?'Custom Range':title)+' • '+prettyDate(a)+' – '+prettyDate(b);
  if(load&&period!=='custom')loadReport();
}
function wireReport(){
  if(!$('#reportFrom'))return;
  $('#reportFrom').value=firstOfMonth();$('#reportTo').value=lastOfMonth();
  document.querySelectorAll('[data-report-period]').forEach(btn=>btn.addEventListener('click',()=>setReportPeriod(btn.dataset.reportPeriod,true)));
  $('#generateIncomeReport').addEventListener('click',()=>{const a=$('#reportFrom').value,b=$('#reportTo').value;if(a&&b)$('#reportPeriodLabel').textContent='Custom Range • '+prettyDate(a)+' – '+prettyDate(b);loadReport()});
  $('#reportStatus').addEventListener('change',()=>{if(reportRows.length){const shown=reportRows.filter(r=>reportFilterMatch(r,$('#reportStatus').value));renderReportTable(shown);$('#reportRangeLabel').textContent=$('#reportFrom').value+' to '+$('#reportTo').value+' • '+shown.length+' of '+reportRows.length+' sessions';}});
  $('#exportIncomeCsv').addEventListener('click',exportCsv);
  $('#exportTipsCsv').addEventListener('click',exportTipsCsv);
  $('#tipHistoryToggle').addEventListener('click',()=>{tipHistoryExpanded=!tipHistoryExpanded;renderTipHistory()});
  $('#tipHistoryList').addEventListener('click',e=>{const btn=e.target.closest('[data-tip-edit]');if(btn)openTipEdit(btn.dataset.tipEdit)});
  $('#tipEditSave').addEventListener('click',saveEditedTip);$('#removeTipBtn').addEventListener('click',removeRecordedTip);
  $('#tipEditClose').addEventListener('click',()=>$('#tipEditDialog').close());$('#tipEditCancel').addEventListener('click',()=>$('#tipEditDialog').close());
  setReportPeriod('month',false);
  loadReport();
}
function init(){
  wireAdminMenu();wireNotifications();wireConfirmation();wireReport();
  $('#shareBookingLinkBtn')?.addEventListener('click',shareFreshBookingLink);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadNotifications()});
  window.addEventListener('coach:admin-ready',()=>{loadNotifications();loadReport()});
  window.addEventListener('coach:data-changed',e=>{
    loadNotifications();
    if(reportRows.length||reportTipRows.length||['payment','tip'].includes(e.detail?.type))loadReport();
    const type=e.detail?.type,id=e.detail?.bookingId;
    if(id&&(type==='booking-confirmed'||type==='manual-booking-created'))setTimeout(()=>openConfirmationCard(id),260);
  });
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-confirm],[data-wait],[data-cancel],#completeSessionBtn,#saveManualBooking')){
      setTimeout(()=>{loadNotifications();if(reportRows.length)loadReport()},900);
    }
  });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();