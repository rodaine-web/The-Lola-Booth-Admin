// The station uses the shared catalogue and server quote; no unit rates live here.
window.lolaStationBooking=function(form,{catalog,selections,business,onChange,apiBase}){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=c=>c==null?'Quote required':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
 const root=document.createElement('section');root.className='booking-keepsake-station';root.hidden=true;form.querySelector('[data-booking-section="addons"]').append(root);
 let enabled=false,offer=null,offerKey='',state={paid:{keychain:0,magnet:0},optional:{},stationCount:1},quote=null,busy=false,error='',timer,request=0;
 const selectedTier=()=>{const data=catalog(),ranks=['ESSENTIAL','SIGNATURE','LUXE'];return selections().filter(([key])=>data.keepsakeStation?.experiences.includes(key)).map(([,s])=>data.packages.find(p=>p.id===s.packageId)).filter(Boolean).map(p=>String(p.tier_key||p.pricing_profile?.tier||String(p.name).match(/\b(Essential|Signature|Luxe)\b/i)?.[1]||'').toUpperCase()).sort((a,b)=>ranks.indexOf(b)-ranks.indexOf(a))[0];};
 function payload(){if(!enabled)return undefined;return {enabled:true,policyVersion:catalog().keepsakeStation.version,...(!business()?{complimentary:state.complimentary}:{}),paid:state.paid,optional:state.optional,...(business()?{stationCount:state.stationCount,hours:state.hours||undefined}:{}),notes:state.notes||''};}
 function status(){const count=(state.paid.keychain||0)+(state.paid.magnet||0),remaining=business()?0:Math.max(0,(offer?.minimumPaid||0)-count);root.querySelector('[data-station-minimum]')?.replaceChildren(document.createTextNode(business()?`${count} keychains / magnets requested`:remaining?`${remaining} more paid keychains or magnets required`:`Minimum satisfied · ${count} paid products`));for(const node of root.querySelectorAll('[data-station-unit]')){const line=quote?.quote?.lines.find(l=>l.key===node.dataset.stationUnit&&!l.complimentary);node.textContent=line?`${line.unitCents==null?'Pricing confirmed in your proposal':money(line.unitCents)+' per unit · '+money(line.totalCents)+' total'}`:'Pricing confirmed in your proposal';}const note=root.querySelector('[data-station-status]');if(note)note.textContent=error||(busy?'Updating your station estimate…':quote?.requestOnly?'Product pricing will be confirmed in your custom proposal.':'');}
 function render(){
  const policy=catalog().keepsakeStation;if(!policy){root.hidden=true;return;}
  const tier=business()?'BUSINESS':selectedTier(),nextOffer=policy.packages[tier];
  if(!business()&&!nextOffer){root.hidden=true;if(enabled){enabled=false;quote=null;state={paid:{keychain:0,magnet:0},optional:{},stationCount:1};}return;}
  root.hidden=false;offer=nextOffer;
  const key=business()?'BUSINESS':tier+':'+policy.version;
  if(offerKey!==key){state.complimentary=nextOffer?.complimentaryChoices[0];offerKey=key;quote=null;}
  const productCard=(p,group)=>`<article class="station-product"><img src="${esc(p.image)}" alt="${esc(p.title)} product example" width="118" height="90" loading="lazy"><div><h4>${esc(p.title)}</h4><p>${esc(p.description)}</p>${group==='optional'?'<p>'+ (p.key==='postcard'?'Printed and mailed to your recipients; addresses collected later.':'Beautifully made for your event; details confirmed in your proposal.')+'</p>':''}<label>Quantity<input type="number" min="0" step="1" data-station-group="${group}" data-station-product="${p.key}" value="${state[group][p.key]||0}" aria-label="${esc(p.title)} quantity"></label><small data-station-unit="${p.key}">Pricing confirmed in your proposal</small></div></article>`;
  root.innerHTML=`<div class="station-intro"><div><p class="station-kicker">A MOMENT CAPTURED. A MEMORY TO TAKE HOME.</p><h3>The Lola Keepsake Station</h3><p>A staffed station for personalized photo keychains, magnets and selected photo gifts. Setup, attendant, printing, assembly and breakdown are included.</p>${business()?'<p>Configure your stations and quantities. We’ll prepare a private custom quote.</p>':`<p><strong>${money(offer.stationCents)} · ${offer.hours} hours · one shared station</strong></p><p>${offer.complimentary} Complimentary Keepsakes when you book the station and purchase at least ${offer.minimumPaid} additional keychains and/or magnets. Minimum ${offer.complimentary+offer.minimumPaid} qualifying products in total.</p>`}<label class="station-enable"><input type="checkbox" data-station-enable ${enabled?'checked':''}> ${business()?'Request Keepsake Stations':'Add the optional Keepsake Station'}</label></div><div class="station-intro-photos">${policy.products.filter(p=>['keychain','magnet'].includes(p.key)).map(p=>`<img src="${esc(p.image)}" alt="${esc(p.title)} product example">`).join('')}</div></div>${enabled?`<div class="station-config">${business()?`<div class="station-business"><label>Number of stations<input type="number" min="1" step="1" data-station-count value="${state.stationCount}"></label><label>Operating hours per station<input type="number" min="0.5" step="0.5" data-station-hours value="${state.hours||''}"></label><p>Equipment, staffing, stock and production capacity will be confirmed with your quote.</p></div>`:`<fieldset><legend>1. Select Complimentary Keepsakes</legend><p>Complimentary total: $0.00 · one event-wide allowance</p>${offer.complimentaryChoices.map((choice,i)=>`<label class="station-free-choice"><input type="radio" name="station-complimentary" data-station-free="${i}" ${choice.keychain===(state.complimentary?.keychain||0)&&choice.magnet===(state.complimentary?.magnet||0)?'checked':''}>${[choice.keychain?choice.keychain+' Photo Keychains':'',choice.magnet?choice.magnet+' Photo Magnets':''].filter(Boolean).join(' + ')}</label>`).join('')}</fieldset>`}<h4>${business()?'Products for Your Event':'2. Purchase Additional Keychains & Magnets'}</h4><p>Paid keychains and magnets share a combined quantity tier. Complimentary quantities do not count toward this tier.</p><div class="station-product-grid">${policy.products.filter(p=>['keychain','magnet'].includes(p.key)).map(p=>productCard(p,'paid')).join('')}</div><p class="station-minimum" data-station-minimum role="status"></p><h4>${business()?'Additional Products':'3. Additional Keepsakes (Optional)'}</h4><p>Each optional product has its own quantity pricing. These do not count toward the required paid keychain/magnet minimum.</p><div class="station-product-grid">${policy.products.filter(p=>!['keychain','magnet'].includes(p.key)).map(p=>productCard(p,'optional')).join('')}</div><label>Station / product notes<textarea maxlength="3000" data-station-notes>${esc(state.notes||'')}</textarea></label><p data-station-status role="status"></p></div>`:''}`;
  status();if(enabled)preview();
 }
 function preview(){clearTimeout(timer);if(!enabled)return;const current=++request;quote=null;busy=true;status();timer=setTimeout(async()=>{try{const response=await fetch(apiBase+'/api/public/keepsake-station/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerType:business()?'BUSINESS':'INDIVIDUAL',selections:selections().map(([,s])=>({experienceId:s.experienceId,...(s.packageId?{packageId:s.packageId}:{})})),keepsakeStation:payload()})});const result=await response.json();if(current!==request)return;if(!response.ok)throw Error(result.error?.message||'Your station estimate is unavailable.');quote=result;error='';}catch(e){if(current===request){quote=null;error=e.message;}}finally{if(current===request){busy=false;status();onChange();}}},350);}
 root.addEventListener('change',e=>{const t=e.target;if(t.hasAttribute('data-station-enable')){if(!t.checked&&[...Object.values(state.paid),...Object.values(state.optional)].some(n=>n>0)&&!window.confirm('Remove the Keepsake Station and its product selections? Your other add-ons will be kept.')){t.checked=true;return;}enabled=t.checked;if(!enabled){request++;quote=null;state={paid:{keychain:0,magnet:0},optional:{},stationCount:1,complimentary:offer?.complimentaryChoices[0]};}render();onChange();}if(t.dataset.stationFree){state.complimentary=offer.complimentaryChoices[Number(t.dataset.stationFree)];preview();onChange();}});
 root.addEventListener('input',e=>{const t=e.target;if(t.dataset.stationProduct){state[t.dataset.stationGroup][t.dataset.stationProduct]=Number(t.value);status();preview();onChange();}if(t.hasAttribute('data-station-count')){state.stationCount=Number(t.value);preview();onChange();}if(t.hasAttribute('data-station-hours')){state.hours=Number(t.value);preview();onChange();}if(t.hasAttribute('data-station-notes'))state.notes=t.value;});
 return {refresh:render,payload,reset(){enabled=false;quote=null;state={paid:{keychain:0,magnet:0},optional:{},stationCount:1};render();},validate(){if(!enabled)return '';if(!root.querySelector('input:invalid')&&!business()&&offer&&state.paid.keychain+state.paid.magnet<offer.minimumPaid)return `Add ${offer.minimumPaid-state.paid.keychain-state.paid.magnet} more paid keychains or magnets for the Keepsake Station.`;return root.querySelector('input:invalid')?'Enter valid station quantities.':'';},subtotal(){return enabled?quote?.quote?.subtotalCents??null:0;},summary(){return !enabled?'':`<div class="summary-next"><h3>Your Keepsake Experience</h3><p>${business()?state.stationCount:1} Keepsake Station${business()&&state.stationCount!==1?'s':''}${offer?' · '+offer.hours+' hours · '+money(offer.stationCents):''}</p>${!business()?`<p>Complimentary Keepsakes: ${state.complimentary?.keychain||0} keychains + ${state.complimentary?.magnet||0} magnets · $0.00</p>`:''}<p>Paid keychains: ${state.paid.keychain||0} · Paid magnets: ${state.paid.magnet||0}</p>${Object.entries(state.optional).filter(([,n])=>n>0).map(([key,n])=>`<p>${esc(catalog().keepsakeStation.products.find(p=>p.key===key)?.title)} × ${n}</p>`).join('')}<p>Station enhancement: ${money(quote?.quote?.subtotalCents)}</p></div>`;}};
};

(() => {
 'use strict';
 const form=document.querySelector('[data-multi-booking]');if(!form)return;
 const base=String(window.LOLA_CONFIG?.apiBase||'').replace(/\/$/,'');
 const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const money=value=>value==null?'Custom quote':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value));
 const definitions=[
 {key:'glam',name:'The Lola Glam',category:'DSLR PHOTO BOOTH',image:'assets/booking-glam.png',description:'A modern, professional photo booth experience.'},
 {key:'360',name:'The Lola 360',category:'360° VIDEO EXPERIENCE',image:'assets/redesign-360-device.jpg',description:'A cinematic 360° video experience.'},
 {key:'mirror',name:'The Lola Magic Mirror',category:'INTERACTIVE MIRROR',image:'assets/redesign-mirror-device.jpg',description:'An interactive, full-length mirror experience.'},
 {key:'vogue',name:'The Lola Vogue',category:'EDITORIAL PHOTO EXPERIENCE',image:'assets/redesign-vogue-device.jpg',description:'A fashion-forward editorial photo experience.'}
 ];
 definitions.push({key:'virtual',name:'The Lola Virtual Booth',category:'VIRTUAL PHOTO BOOTH',image:'assets/business-corporate-reference.png',description:'A branded digital photo experience for phones and computers.'});
 let virtualDuration=new URLSearchParams(location.search).get('virtualDuration')||'';
 if(new URLSearchParams(location.search).get('customerType')==='BUSINESS')form.querySelector('[name=customerType]').value='BUSINESS';
 let catalog={experiences:[],packages:[],addons:[]},chosen=new Map(),addons=new Map(),expanded=false,ready=false,busy=false,submissionId=crypto.randomUUID();
 const el=selector=>form.querySelector(selector);
 const fieldMessages={
  phone:'Enter a valid phone number.',eventDate:'Choose today or a later event date.',
  email:'Enter a valid email address.',guestCount:'Enter a guest count from 1 to 100,000.',
  eventStartTime:'Enter a valid start time.',eventEndTime:'Enter an end time different from the start time.'
 };
 const fieldErrors=new Map();
 function clearFieldError(field){
  const error=fieldErrors.get(field);if(!error)return;
  error.remove();fieldErrors.delete(field);field.removeAttribute('aria-invalid');
  const ids=(field.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==error.id);
  if(ids.length)field.setAttribute('aria-describedby',ids.join(' '));else field.removeAttribute('aria-describedby');
 }
 function showFieldErrors(errors,status){
  const messages=document.createElement('ul');
  for(const [name,issues] of Object.entries(errors)){
   const field=form.elements.namedItem(name);
   if(!(field instanceof HTMLElement)||field.type==='hidden')continue;
   const message=issues?.includes('This field is required.')?'This field is required.':fieldMessages[name]||'Check this field and try again.';
   const label=field.labels?.[0]?.firstChild?.textContent.trim().replace(/\s\*$/,'');
   if(!field.id)field.id='booking-input-'+name;
   const inline=document.createElement('span');inline.className='field-error';inline.id=field.id+'-error';inline.textContent=message;
   (field.closest('label')||field).insertAdjacentElement('afterend',inline);fieldErrors.set(field,inline);
   field.setAttribute('aria-invalid','true');
   field.setAttribute('aria-describedby',[field.getAttribute('aria-describedby'),inline.id].filter(Boolean).join(' '));
   const item=document.createElement('li'),link=document.createElement('a');
   link.href='#'+field.id;link.textContent=label?label+': '+message:message;
   link.addEventListener('click',event=>{event.preventDefault();field.focus();});
   item.append(link);messages.append(item);
  }
  if(!messages.childElementCount)return false;
  status.textContent='Please correct the highlighted fields.';
  status.append(messages);return true;
 }
 form.addEventListener('input',event=>clearFieldError(event.target));
 const businessEvents=['Corporate Event','Conference','Brand Activation','Product Launch','Trade Show','Company Celebration','Other Business Event'];
 const eventType=el('[name=eventType]');
 function cleanCelebrationEvents(){for(const option of [...eventType.options])if(/corporate/i.test(option.textContent))option.remove();}
 cleanCelebrationEvents();let individualEvents=eventType.innerHTML;
 function business(){return el('[name=customerType]').value==='BUSINESS';}
 const station=window.lolaStationBooking(form,{catalog:()=>catalog,selections:()=>[...chosen],business,onChange:summary,apiBase:base});
 function catalogGuidance(){return business()?'Select experiences and optional add-ons. We’ll curate your custom proposal.':'Choose available catalog packages. Pricing will be confirmed in your quote.';}
 function submitLabel(){return business()?'Request a Quote →':'Submit Request →';}
 function updateMode(){document.body.classList.toggle('business-booking',business());document.querySelectorAll('[data-customer-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.customerChoice===el('[name=customerType]').value)));if(ready)el('[data-catalog-status]').textContent=catalogGuidance();const current=eventType.value;if(business()){if(!eventType.hasAttribute('data-business-event-types')){cleanCelebrationEvents();individualEvents=eventType.innerHTML;}eventType.setAttribute('data-business-event-types','');eventType.innerHTML='<option value="">Select business event type</option>'+businessEvents.map(x=>'<option>'+x+'</option>').join('');eventType.value=businessEvents.includes(current)?current:'';}else if(eventType.hasAttribute('data-business-event-types')){eventType.removeAttribute('data-business-event-types');eventType.innerHTML=individualEvents;eventType.value='';}el('[data-business-company]').hidden=!business();el('[data-booking-selection-help]').textContent=business()?'Choose the experiences you’re interested in. We’ll curate a custom package for your business event.':'Select one or more experiences for your event. Each experience has its own package. ';el('button[type=submit]').textContent=submitLabel();el('[data-booking-price-help]').textContent=business()?'We’ll review your preferences and send a proposal with pricing.':'Starting prices are estimates. Availability, custom services and the final quote will be confirmed by LOLA.';}

 function eligible(addon){if(addon.pricing_policy){const policy=addon.pricing_policy;return (business()||!['PRINTS','EXTRA_HOURS','TRAVEL'].includes(policy.category))&&[...chosen].some(([key,item])=>policy.experiences.includes(key)&&!catalog.packages.find(p=>p.id===item.packageId)?.pricing_profile?.includedAddonKeys?.includes(policy.key));}const keys=[...chosen.keys()],name=addon.name.toLowerCase();if(/audio.*guestbook/.test(name)&&keys.includes('audio'))return false;if(/print|guestbook/.test(name)&&!/audio/.test(name)&&!keys.includes('glam'))return false;if(/backdrop/.test(name)&&!keys.some(x=>['glam','vogue'].includes(x)))return false;return keys.length>0;}
 function custom(pkg){return pkg.pricing_mode==='CUSTOM'||/custom/i.test(pkg.website_key||pkg.name);}
 function renderExperiences(){
  const active=document.activeElement;const focusKey=active?.dataset?.experience?'[data-experience="'+active.dataset.experience+'"]':active?.dataset?.experiencePackage?'[data-experience-package="'+active.dataset.experiencePackage+'"]':null;
  el('[data-booking-experiences]').innerHTML=definitions.filter(def=>business()?def.key!=='audio':def.key!=='virtual').map(def=>{
   const experience=catalog.experiences.find(x=>x.key===def.key&&(business()||catalog.packages.some(p=>p.experience_id===x.id))),options=catalog.packages.filter(x=>x.experience_id===experience?.id&&(!catalog.pricingVersion||x.catalog_key==='STANDARD'||x.pricing_profile?.quoteRequired)),selection=chosen.get(def.key),pkg=options.find(x=>x.id===selection?.packageId),available=!!experience&&options.length>0;
   if(business())return `<article class="booking-experience-card"><div class="business-photo-frame">${window.lolaBusinessPhoto?window.lolaBusinessPhoto(def.key):`<img src="${def.image}" alt="${esc(def.name)} equipment">`}<input id="business-booking-${def.key}" data-experience="${def.key}" type="checkbox" aria-label="Add ${esc(def.name)} to my event" ${selection?'checked':''} ${experience?'':'disabled'}></div><div class="booking-card-body"><label for="business-booking-${def.key}">Add ${esc(def.name)} to my event</label><h3>${esc(def.name)}</h3><strong>${esc(def.category)}</strong><p>${esc(def.description)}</p>${def.key==='virtual'&&selection?`<label>Virtual Booth duration<select data-virtual-duration aria-label="Virtual Booth duration" required><option value="">Choose a duration</option>${Object.entries(catalog.virtualDurations||window.LOLA_VIRTUAL_DURATIONS).map(([k,v])=>`<option value="${k}" ${virtualDuration===k?'selected':''}>${v}</option>`).join('')}</select></label>`:''}</div></article>`;
   return `<article class="booking-experience-card">${window.lolaExperiencePicture&&def.key!=='audio'?window.lolaExperiencePicture(def.key,'booking'):`<img src="${def.image}" alt="${esc(def.name)} equipment">`}<div class="booking-card-body"><label><input data-experience="${def.key}" type="checkbox" ${selection?'checked':''} ${available?'':'disabled'}> Add ${esc(def.name)} to my event</label><h3>${esc(def.name)}</h3><strong class="booking-category">${esc(def.category)}</strong><p>${esc(def.description)}</p><label>Package for ${esc(def.name)}<select data-experience-package="${def.key}" ${selection?'':'disabled'} ${selection?'required':''}><option value="">Select a package</option>${options.map(x=>`<option value="${esc(x.id)}" ${pkg?.id===x.id?'selected':''}>${esc(x.pricing_profile?.tier||x.name)}${!business()&&!custom(x)?' — '+money(x.starting_price):''}</option>`).join('')}</select></label><small>${available?'Check the box above to choose a package.':'Packages are currently unavailable. Please contact LOLA.'}</small>${pkg&&custom(pkg)?`<label>Your custom requirements<textarea data-custom-notes="${def.key}" maxlength="1500">${esc(selection.customNotes||'')}</textarea></label>`:''}<details><summary>View package details →</summary>${pkg?`<p><strong>${esc(pkg.name)}</strong>${business()?'':' · '+(custom(pkg)?'Custom quote':money(pkg.starting_price))}</p>${pkg.duration?`<p>Duration: ${esc(pkg.duration)} hours</p>`:''}<p>${esc(pkg.website_short_description||'')}</p><ul>${(pkg.website_features?.length?pkg.website_features:pkg.items||[]).map(x=>`<li>${esc(typeof x==='string'?x:x.label)}</li>`).join('')}</ul>${custom(pkg)?'<p>Tell us what you need. A personalized quote will be prepared.</p>':''}`:'<p>Select a package to view its catalog details.</p>'}</details></div></article>`;
  }).join('');
  if(focusKey)el(focusKey)?.focus();
 }
 function renderAddons(){
  station.refresh();
  const eligibleItems=catalog.addons.filter(eligible);for(const id of addons.keys())if(!eligibleItems.some(x=>x.id===id))addons.delete(id);
  const card=item=>`<article class="booking-addon-card"><img src="${window.lolaAddonImage(item)}" alt="${esc(item.name)} illustration" width="1536" height="1024" loading="lazy"><label><input data-addon="${esc(item.id)}" type="checkbox" ${addons.has(item.id)?'checked':''}><span><strong>${esc(item.name)}</strong>${business()?'':'<br>'+(item.pricing_type==='CUSTOM'?'Custom quote':money(item.price))+(item.pricing_type==='PER_HOUR'?' / hour':'')}</span></label><p>${business()?'':esc(item.description||'')}</p>${addons.has(item.id)&&(item.pricing_policy?.maxQuantity>1||['PER_HOUR','PER_GUEST','PER_UNIT'].includes(item.pricing_type))?`<label>Quantity for ${esc(item.name)}<input type="number" data-addon-quantity="${esc(item.id)}" value="${addons.get(item.id)}" min="1" max="${item.pricing_policy?.maxQuantity||24}" required></label>`:''}</article>`;
  el('[data-booking-addons]').innerHTML=eligibleItems.slice(0,6).map(card).join('')||'<p>Choose an experience to see eligible add-ons.</p>';
  el('[data-booking-more-addons]').innerHTML=eligibleItems.slice(6).map(card).join('');el('[data-booking-more-addons]').hidden=!expanded;
  const more=el('[data-more-addons]');more.hidden=eligibleItems.length<=6;more.textContent=expanded?'− Show fewer add-ons':`+ View More Add-ons (${Math.max(0,eligibleItems.length-6)} more options)`;more.setAttribute('aria-expanded',String(expanded));
 }
 function summary(){
  const rows=[...chosen].map(([key,item])=>{const pkg=catalog.packages.find(x=>x.id===item.packageId);return `<p><strong>${esc(definitions.find(x=>x.key===key).name)}</strong>${business()?'':' — '+(pkg?esc(pkg.name):'Choose a package')}${pkg&&!business()?' · '+(custom(pkg)?'Custom quote':money(pkg.starting_price)):''}</p>`;});
  const extras=[...addons].map(([id,quantity])=>{const item=catalog.addons.find(x=>x.id===id);return `<p>${esc(item.name)} × ${quantity}${business()?'':' · '+(item.pricing_type==='CUSTOM'?'Custom quote':money(Number(item.price)*quantity))}</p>`;});
  el('[data-booking-summary]').innerHTML=rows.length?rows.join('')+(extras.length?'<h3>Selected add-ons</h3>'+extras.join(''):''):'Select an experience to start your request.';
  if(!business()&&rows.length){const ps=[...chosen.values()].map(s=>catalog.packages.find(p=>p.id===s.packageId)),as=[...addons].map(([id,quantity])=>({item:catalog.addons.find(a=>a.id===id),quantity}));const fixed=station.subtotal()!==null&&ps.every(p=>p&&!custom(p))&&as.every(({item})=>item.pricing_type!=='CUSTOM');const total=(station.subtotal()??0)/100+ps.reduce((n,p)=>n+Number(p?.starting_price||0),0)+as.reduce((n,a)=>n+Number(a.item.price||0)*a.quantity,0);el('[data-booking-summary]').innerHTML+='<div class="summary-next"><strong>'+ (fixed?'Estimated subtotal':'Custom quotation')+'</strong><h3>'+(fixed?money(total):'Request a Quote')+'</h3><p>Final pricing, applicable taxes and logistics will be confirmed in your proposal.</p></div>'; }
  el('[data-booking-summary]').innerHTML+=station.summary();
 }
 form.addEventListener('input',event=>{
  const target=event.target;
  if(target.dataset.addonQuantity){addons.set(target.dataset.addonQuantity,Number(target.value));summary();}
  if(target.dataset.customNotes&&chosen.has(target.dataset.customNotes))chosen.get(target.dataset.customNotes).customNotes=target.value;
 });
 form.addEventListener('change',event=>{
  const target=event.target;
  if(target.name==='customerType'){if(!business())chosen.delete('virtual');else chosen.delete('audio');updateMode();renderExperiences();renderAddons();summary();loadCatalog();}
  if(target.matches('[data-virtual-duration]'))virtualDuration=target.value;
  if(target.dataset.experience){const key=target.dataset.experience;target.checked?chosen.set(key,{experienceId:catalog.experiences.find(x=>x.key===key&&(business()||catalog.packages.some(p=>p.experience_id===x.id))).id,packageId:''}):chosen.delete(key);renderExperiences();renderAddons();}
  if(target.dataset.experiencePackage){const item=chosen.get(target.dataset.experiencePackage);if(item){item.packageId=target.value;item.customNotes='';renderExperiences();renderAddons();}}
  if(target.dataset.customNotes)chosen.get(target.dataset.customNotes).customNotes=target.value;
  if(target.dataset.addon){const item=catalog.addons.find(x=>x.id===target.dataset.addon);if(target.checked&&['inflatable-enclosure','premium-enclosure'].includes(item?.pricing_policy?.key))for(const other of catalog.addons)if(other.id!==item.id&&['inflatable-enclosure','premium-enclosure'].includes(other.pricing_policy?.key))addons.delete(other.id);target.checked?addons.set(target.dataset.addon,1):addons.delete(target.dataset.addon);renderAddons();}
  if(target.dataset.addonQuantity)addons.set(target.dataset.addonQuantity,Number(target.value));
  summary();
 });
 el('[data-more-addons]').addEventListener('click',()=>{expanded=!expanded;renderAddons();});
 async function loadCatalog(){
  ready=false;el('button[type=submit]').disabled=true;el('[data-catalog-retry]').hidden=true;
  try {if(!/^https:\/\//.test(base)&&!/^http:\/\/(localhost|127\.0\.0\.1):/.test(base))throw new Error('Catalog unavailable');const response=await fetch(base+'/api/public/booking-catalog'+(business()?'?customerType=BUSINESS':''),{headers:{Accept:'application/json'},cache:'no-store'});if(!response.ok)throw new Error('Catalog unavailable');catalog=await response.json();
   const requested=new URLSearchParams(location.search);

   if(requested.get('experience')==='audio'&&!definitions.some(d=>d.key==='audio'))definitions.push({key:'audio',name:'The Lola Audio Guestbook',category:'STANDALONE RENTAL',image:'assets/audio.jpg',description:'Flat $299 per event. Delivery or round-trip shipping quoted separately.'});
   if(requested.get('experience')){
    const experience=catalog.experiences.find(x=>x.key===requested.get('experience'));
    const pkg=catalog.packages.find(x=>x.id===requested.get('packageId')&&x.experience_id===experience?.id&&(!catalog.pricingVersion||x.catalog_key==='STANDARD'||x.pricing_profile?.quoteRequired));
    if(experience&&(pkg||requested.get('customerType')==='BUSINESS'))chosen.set(experience.key,{experienceId:experience.id,packageId:pkg?.id||'',customNotes:''});
   }
   if(business()&&requested.get('experiences'))for(const key of requested.get('experiences').split(',')){const x=catalog.experiences.find(x=>x.key===key);if(x&&definitions.some(d=>d.key===key))chosen.set(key,{experienceId:x.id,packageId:'',customNotes:''});}
   if(requested.get('addons'))for(const id of requested.get('addons').split(',')){const a=catalog.addons.find(a=>a.id===id);if(a&&eligible(a))addons.set(id,1);}
   updateMode();ready=true;renderExperiences();renderAddons();summary();el('[data-catalog-status]').textContent=catalogGuidance();}
  catch {el('[data-catalog-status]').textContent='We couldn’t load available options. Please retry or contact LOLA.';el('[data-catalog-retry]').hidden=false;}
  el('button[type=submit]').disabled=!ready;
 }
 el('[data-catalog-retry]').addEventListener('click',loadCatalog);
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!ready)return;
  const status=el('[data-form-status]');status.className='';
  for(const field of fieldErrors.keys())clearFieldError(field);
  if(!chosen.size){status.textContent=business()?'Choose at least one experience.':'Choose at least one experience and its package.';status.focus();return;}
  if(!business()&&[...chosen.values()].some(x=>!x.packageId)){status.textContent='Choose a package for every selected experience.';status.focus();return;}
  const stationError=station.validate();if(stationError){status.textContent=stationError;status.focus();return;}
  if(!form.reportValidity())return;
  const payload=Object.fromEntries(new FormData(form));payload.guestCount=Number(payload.guestCount);payload.marketing_email_opt_in=el('[name=marketing_email_opt_in]').checked;payload.formKind='BOOKING';payload.form_id='availability';payload.bookingVersion=2;if(catalog.pricingVersion)payload.pricingVersion=catalog.pricingVersion;payload.eventCategory=business()?'CUSTOM_PRODUCTION':'PRIVATE_CELEBRATION';payload.catalogKey=business()?'CUSTOM':'STANDARD';payload.submissionId=submissionId;payload.selections=[...chosen].map(([key,x])=>business()?{experienceId:x.experienceId,...(key==='virtual'?{virtualDuration}:{})}:{...x});if(station.payload())payload.keepsakeStation=station.payload();payload.addons=[...addons].map(([addonId,quantity])=>({addonId,quantity}));payload.landing_page_url=location.origin+location.pathname;
  try {for(const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','gbraid','wbraid']){const value=sessionStorage.getItem('lola_'+key);if(value)payload[key]=value;}payload.referrer_url=sessionStorage.getItem('lola_referrer_url')||document.referrer||'';}catch{}
  const button=el('button[type=submit]');busy=true;button.disabled=true;button.textContent='Submitting…';status.textContent='';
  try {const response=await fetch(base+'/api/public/inquiries',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload)});const data=await response.json().catch(()=>({}));if(!response.ok){const fields=data.error?.details?.fieldErrors;if(fields&&showFieldErrors(fields,status))return;throw new Error(response.status===429?'We’re receiving too many requests right now. Please wait a little and try again.':fields?'Check your booking details and try again.':data.error?.message||'We couldn’t submit your request right now. Your information is still here. Please try again.');}window.lolaTrackLeadConversion?.(data,submissionId);status.className='success';status.textContent=business()?'Your Quote Request Has Been Submitted! We’ve received your preferences. Our team will review your event and share a proposal with pricing. Your date is not reserved yet.':'Your Request Has Been Submitted! Thank you for choosing The LOLA Booth. We’ve received your event details and selected experiences. Our team will review availability and contact you with the next steps. Your date is not reserved yet.';const submittedAsBusiness=business();form.reset();station.reset();if(submittedAsBusiness)el('[name=customerType]').value='BUSINESS';updateMode();chosen.clear();virtualDuration='';addons.clear();submissionId=crypto.randomUUID();renderExperiences();renderAddons();summary();}
  catch(error){status.textContent=error.message;}
  finally {busy=false;button.disabled=false;button.textContent=submitLabel();status.focus();}
 });
 window.addEventListener('lola:design-ready',()=>{renderExperiences();});
 updateMode();renderExperiences();renderAddons();loadCatalog();
})();
