function paymentAttachmentIndicator(p){return p.attachment?`<span class="attachment-present" aria-label="Pièce jointe présente" title="Pièce jointe présente">✓</span><button type="button" class="attachment-eye" data-view-attachment="${p.attachment.id}" aria-label="Voir la pièce jointe" title="Voir la pièce jointe"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>`:'<span class="attachment-missing" aria-label="Aucune pièce jointe" title="Aucune pièce jointe">✕</span>';}
let editingRecurring=null,editingPayment=null,attachmentPayment=null,validationPayment=null,printPayment=null,lifecycleExpense=null;
let chargeTab='entry',selectedExpense=null,chargeFilters={search:'',from:'',to:'',status:'',activity:'active'};
function paymentIsPaid(p){return p.method!=='Chèque'||p.status==='validated';}
function expenseIsActive(expense){return expense.active!==false;}
function paymentHasActiveCharge(p){return state.expenses.some(x=>x.id===p.expenseId&&expenseIsActive(x));}
function expenseCommitted(expense){return state.expensePayments.filter(p=>p.expenseId===expense.id&&p.active!==false).reduce((sum,p)=>sum+p.amountCents,0);}
function expensePaid(expense){return state.expensePayments.filter(p=>p.expenseId===expense.id&&p.active!==false&&paymentIsPaid(p)).reduce((sum,p)=>sum+p.amountCents,0);}
function expenseStatus(expense){const paid=expensePaid(expense);return paid===0&&expenseCommitted(expense)>0?'Chèque en instance':paid===0?'Non payée':paid>=expense.amountCents?'Payée':'Partiellement payée';}
function chargeSupplierSelect(id){return `<label>Fournisseur<select name="supplierId">${options('suppliers','Facultatif')}</select></label>`.replace(`value="${id}"`,`value="${id}" selected`);}
function chargeDate(){return new Date().toISOString().slice(0,10);}
function chargeSummary(){
 const total=state.expenses.filter(expenseIsActive).reduce((s,x)=>s+x.amountCents,0),paid=state.expensePayments.filter(p=>p.active!==false&&paymentIsPaid(p)&&paymentHasActiveCharge(p)).reduce((s,x)=>s+x.amountCents,0);
 const pending=state.expensePayments.filter(p=>p.active!==false&&p.method==='Chèque'&&!paymentIsPaid(p)&&paymentHasActiveCharge(p)).reduce((s,x)=>s+x.amountCents,0);
 return {total,paid,pending,remaining:total-paid};
}
function renderCharges(){
 const {total,paid,pending,remaining}=chargeSummary();
 let html=`<div class="cards">${[['Total charges',money(total/100)],['Montant payé',money(paid/100)],['Reste à payer',money(remaining/100)],['Chèques en instance',money(pending/100)]].map(([title,value])=>`<div class="card">${title}<strong>${value}</strong></div>`).join('')}</div>`;
 if(chargeTab==='fuel')html+=renderFuel();
 if(chargeTab==='entry')html+=`<div class="panel"><h3>Saisir une charge</h3><form data-kind="expenses">${field('label','Libellé / Dépense')}${field('category','Catégorie (loyer, transport…)')}${field('amount','Montant total','number')}${field('date','Date','date',chargeDate())}<label>Fournisseur<select name="supplierId">${options('suppliers','Facultatif')}</select></label>${field('reference','Référence / Facture')}${field('notes','Notes')}<button>Enregistrer la charge</button></form><p>Le paiement se saisit séparément dans Paiements des charges. Les montants correspondent à la dépense totale, dans la devise de l’entreprise.</p></div>`;
 if(chargeTab==='recurring'){
 const r=editingRecurring||{label:'',category:'',amount:'',active:true,startMonth:chargeDate().slice(0,7)};
 html+=`<div class="panel"><h3>${editingRecurring?'Modifier une charge périodique':'Ajouter une charge périodique'}</h3><form id="recurring-form" data-kind="recurringCharges">${field('label','Libellé','text',r.label)}${field('category','Catégorie','text',r.category)}${field('amount','Montant mensuel','number',r.amount)}${field('startMonth','À partir du mois','month',r.startMonth)}${chargeSupplierSelect(r.supplierId)}<label>État<select name="active"><option value="true" ${r.active?'selected':''}>Active</option><option value="false" ${!r.active?'selected':''}>En pause</option></select></label><button>Enregistrer</button>${editingRecurring?'<button type="button" id="cancel-recurring" class="secondary">Annuler</button>':''}</form><p>Une charge est créée au début de chaque mois (UTC). La modification concerne les prochaines échéances. Une pause conserve les charges existantes ; les mois en pause ne sont pas rattrapés à la reprise.</p>${table(['Charge','Catégorie','Fournisseur','Montant mensuel','Début','État','Actions'],state.recurringCharges.map(x=>[esc(x.label),esc(x.category),esc(x.supplierName),money(x.amount),esc(x.startMonth),x.active?'Active':'En pause',`<button data-edit-recurring="${x.id}" class="secondary">Modifier</button><button data-toggle-recurring="${x.id}" class="${x.active?'danger':''}">${x.active?'Pause':'Activer'}</button>`]))}</div>`;
 }
 if(chargeTab==='history'){
 const rows=state.expenses.filter(x=>(chargeFilters.activity==='all'||(chargeFilters.activity==='inactive'?!expenseIsActive(x):expenseIsActive(x)))&&(!chargeFilters.search||[x.label,x.category,x.reference,x.supplierName].join(' ').toLowerCase().includes(chargeFilters.search.toLowerCase()))&&(!chargeFilters.from||x.date>=chargeFilters.from)&&(!chargeFilters.to||x.date<=chargeFilters.to)&&(!chargeFilters.status||expenseStatus(x)===chargeFilters.status));
 html+=`<div class="panel"><h3>Historique des charges</h3><form id="charge-filter">${field('search','Rechercher','text',chargeFilters.search)}${field('from','Du','date',chargeFilters.from)}${field('to','Au','date',chargeFilters.to)}<label>Statut<select name="status"><option value="">Tous</option>${['Non payée','Chèque en instance','Partiellement payée','Payée'].map(status=>`<option ${chargeFilters.status===status?'selected':''}>${status}</option>`).join('')}</select></label><label>État<select name="activity">${[['active','Actives'],['inactive','Non actives'],['all','Toutes']].map(([value,label])=>`<option value="${value}" ${chargeFilters.activity===value?'selected':''}>${label}</option>`).join('')}</select></label><button>Filtrer</button><button type="button" id="reset-charge-filters" class="secondary">Réinitialiser</button></form>${table(['Date','Charge / catégorie','Fournisseur','Référence','Total','Payé','Reste','Statut','État','Actions'],rows.map(x=>[esc(x.date),`${esc(x.label)}<br><small>${esc(x.category)}</small>`,esc(x.supplierName),esc(x.reference),money(x.amount),money(expensePaid(x)/100),money((x.amountCents-expensePaid(x))/100),esc(expenseStatus(x)),expenseIsActive(x)?'Active':'Non active',`${expenseIsActive(x)&&expenseCommitted(x)<x.amountCents?`<button data-pay-expense="${x.id}">Payer</button>`:''}${state.currentUser.role==='admin'?`<button data-admin-edit="expenses/${x.id}" class="secondary">Modifier</button><button data-lifecycle-expense="${x.id}" class="${expenseIsActive(x)?'danger':'secondary'}">${expenseIsActive(x)?'Supprimer':'Réactiver'}</button>`:''}`]))}<p>${rows.length} charge(s) affichée(s) · Total : ${money(rows.reduce((sum,x)=>sum+x.amountCents,0)/100)}</p></div>`;
 }
 if(chargeTab==='deleted'&&state.currentUser.role==='admin')html+=`<div class="panel" style="overflow-x:auto"><h3>Historique des suppressions / désactivations</h3><p>Les charges restent dans la base. Chaque désactivation et réactivation est conservée avec son motif.</p>${table(['Date / heure','Charge','Montant','Action','Motif','Utilisateur','État actuel','Actions'],state.expenseLifecycleHistory.map(event=>{const expense=state.expenses.find(x=>x.id===event.expenseId);return [esc(event.at.replace('T',' ').slice(0,19)+' UTC'),esc(event.snapshot.label),money(event.snapshot.amount),esc(event.action),esc(event.reason),esc(event.actor),expense&&expenseIsActive(expense)?'Active':'Non active',expense&&!expenseIsActive(expense)?`<button data-lifecycle-expense="${expense.id}">Réactiver</button>`:'—'];}))}</div>`;
 if(lifecycleExpense)html+=`<div class="panel"><h3>${expenseIsActive(lifecycleExpense)?'Supprimer':'Réactiver'} — ${esc(lifecycleExpense.label)}</h3><form id="expense-lifecycle">${field('reason','Motif (obligatoire)')}<button>Confirmer</button><button type="button" id="cancel-expense-lifecycle" class="secondary">Annuler</button></form><p>Une charge non active est exclue des totaux actifs et des nouveaux paiements. Ses paiements et justificatifs restent consultables. Cette action ne met pas en pause son modèle périodique.</p></div>`;
 if(chargeTab==='payments')html+=renderChargePayments();
 return html;
}
document.addEventListener('submit',e=>{if(e.target.id==='charge-filter'){e.preventDefault();e.stopImmediatePropagation();chargeFilters=Object.fromEntries(new FormData(e.target));render();}});
document.addEventListener('click',e=>{if(e.target.closest('#reset-charge-filters')){chargeFilters={search:'',from:'',to:'',status:'',activity:'active'};render();}});
document.addEventListener('change',e=>{if(page==='charges'&&e.target.name==='expenseId'){selectedExpense=Number(e.target.value);const expense=state.expenses.find(x=>x.id===selectedExpense);if(expense){e.target.form.querySelector('[name="amount"]').value=(expense.amountCents-expenseCommitted(expense))/100;e.target.form.querySelector('[name="supplierId"]').value=expense.supplierId||'';e.target.form.querySelector('[name="reference"]').value=expense.reference||'';}}});

document.addEventListener('click',async e=>{const button=e.target.closest('button');if(!button)return;try{
 if(button.dataset.editRecurring){editingRecurring={...state.recurringCharges.find(x=>x.id===Number(button.dataset.editRecurring))};render();}
 if(button.id==='cancel-recurring'){editingRecurring=null;render();}
 if(button.dataset.toggleRecurring){const r=state.recurringCharges.find(x=>x.id===Number(button.dataset.toggleRecurring));await api('recurringCharges',{...r,active:!r.active});editingRecurring=null;await load();}
 }catch(error){$('#notice').textContent=error.message;}});

document.addEventListener('change',e=>{if(page==='charges'&&e.target.name==='method'){
 const cheque=e.target.value==='Chèque';const form=e.target.form;
 form.querySelector('#cheque-fields').hidden=!cheque;
 for(const name of ['chequeNumber','chequeDueDate']){const input=form.querySelector(`[name="${name}"]`);input.required=cheque;input.disabled=!cheque;}
 form.querySelector('[name="bankId"]').required=cheque;
}});
function renderChargePayments(){
 const unpaid=state.expenses.filter(x=>expenseIsActive(x)&&expenseCommitted(x)<x.amountCents);
 const current=editingPayment;
 const selected=current?state.expenses.find(x=>x.id===current.expenseId):unpaid.find(x=>x.id===selectedExpense);
 const amount=current?.amount??(selected?(selected.amountCents-expenseCommitted(selected))/100:'');
 const bank=current?.bankId||'';
 const method=current?.method||'Espèces';
 let html=`<div class="panel"><h3>${current?'Modifier le paiement':'Enregistrer un paiement'}</h3>`;
 if(unpaid.length||current)html+=`<form id="payment-form" data-kind="expensePayments"><label>Charge<select name="expenseId" required ${current?'disabled':''}><option value="">Choisir une charge</option>${(current?[selected]:unpaid).map(x=>`<option value="${x.id}" ${x.id===(current?.expenseId||selectedExpense)?'selected':''}>${esc(x.label)} — disponible ${money((x.amountCents-expenseCommitted(x)+(current?.amountCents||0))/100)}</option>`).join('')}</select></label>${field('amount','Montant du paiement','number',amount)}${field('date','Date de saisie / émission','date',current?.date||chargeDate())}<label>Mode de paiement<select name="method">${['Espèces','Virement','App banque','Chèque','Carte','Autre'].map(m=>`<option ${method===m?'selected':''}>${m}</option>`).join('')}</select></label><label>Banque<select name="bankId" ${method==='Chèque'?'required':''}><option value="">Choisir une banque</option>${state.banks.filter(b=>b.active||b.id===bank).map(b=>`<option value="${b.id}" ${b.id===bank?'selected':''}>${esc(b.name)}</option>`).join('')}</select></label><div id="cheque-fields" ${method==='Chèque'?'':'hidden'}>${field('chequeNumber','Numéro du chèque','text',current?.chequeNumber)}${field('chequeDueDate','Date d’échéance / à payer le','date',current?.chequeDueDate)}</div>${chargeSupplierSelect(current?.supplierId||selected?.supplierId)}${field('reference','Référence paiement','text',current?current.reference:selected?.reference)}${field('notes','Notes','text',current?.notes)}${current?`<div class="payment-existing-attachment"><span>Pièce jointe actuelle</span><div>${paymentAttachmentIndicator(current)}</div></div>`:''}<label>${current?.attachment?'Remplacer le justificatif':'Justificatif'} (PDF, PNG, JPEG · 5 Mo)<input type="file" name="attachmentFile" accept="application/pdf,image/png,image/jpeg">${current?.attachment?'<small>Sans nouveau fichier, la pièce jointe actuelle est conservée.</small>':''}</label><button>${current?'Enregistrer les modifications':'Enregistrer le paiement'}</button>${current?'<button type="button" id="cancel-payment" class="secondary">Annuler</button>':''}</form><p>Les chèques restent en instance jusqu’à validation de leur encaissement. Leurs montants sont réservés pour éviter un double paiement.</p>`;
 else html+='<p>Aucune charge disponible pour un nouveau paiement.</p>';
 html+='</div>';
 if(validationPayment)html+=`<div class="panel"><h3>Valider l’encaissement — ${esc(validationPayment.chequeNumber)}</h3><form id="validate-payment">${field('clearedDate','Date réelle d’encaissement','date',chargeDate())}<button>Confirmer l’encaissement</button><button type="button" id="cancel-payment-action" class="secondary">Annuler</button></form></div>`;
 if(attachmentPayment)html+=`<div class="panel"><h3>Joindre le justificatif signé — ${esc(attachmentPayment.chequeNumber||attachmentPayment.label)}</h3><form id="attach-payment"><label>Document signé (PDF, PNG, JPEG · 5 Mo)<input type="file" name="attachmentFile" accept="application/pdf,image/png,image/jpeg" required></label><button>Enregistrer le document</button><button type="button" id="cancel-payment-action" class="secondary">Annuler</button></form></div>`;
 if(printPayment){const template=String(printPayment.bankName).toUpperCase().includes('CDM')?'cdm':'generic';html+=`<div class="panel"><h3>Imprimer le chèque — ${esc(printPayment.chequeNumber)}</h3><form id="print-payment">${field('beneficiary','Bénéficiaire','text',printPayment.supplierName||printPayment.label)}<label>Montant en lettres<input name="words" value="${esc(template==='cdm'?amountToArabicWords(printPayment.amount):amountToWords(printPayment.amount,state.settings.currency||'MAD'))}" readonly style="min-width:350px"></label><label>Ville<input name="city" value="${template==='cdm'?'الرباط':'Rabat'}" readonly></label><label>Modèle<select name="chequeTemplate"><option value="cdm" ${template==='cdm'?'selected':''}>CDM — Word 22 × 11 cm</option><option value="generic" ${template==='generic'?'selected':''}>Générique</option></select></label><label>Décalage horizontal (mm)<input name="offsetX" type="number" step="0.5" value="0"></label><label>Décalage vertical (mm)<input name="offsetY" type="number" step="0.5" value="0"></label><button>Imprimer</button><button type="button" id="cancel-payment-action" class="secondary">Annuler</button></form><p>CDM : papier personnalisé 22 × 11 cm, échelle 100 %, sans marges ni en-têtes/pieds de page. Champs placés séparément : montant, lettres, bénéficiaire, ville et date. Police Sakkal Majalla 14 gras. Testez sur une feuille ; les décalages déplacent le texte à droite/en bas si positifs.</p></div>`;}
 html+=`<div class="panel" style="overflow-x:auto"><h3>Historique des paiements</h3>${table(['Date','Charge','Fournisseur','Montant','Mode','Statut','État charge','Banque','N° chèque','Échéance','Encaissement','Référence','Pièce jointe','Actions','Modifié par'],state.expensePayments.map(p=>[esc(p.date),esc(p.label),esc(p.supplierName),money(p.amount),esc(p.method),p.active===false?'Non actif':paymentIsPaid(p)?'Validé':'En instance',paymentHasActiveCharge(p)?'Active':'Non active',esc(p.bankName),esc(p.chequeNumber),esc(p.chequeDueDate),esc(p.clearedDate),esc(p.reference),paymentAttachmentIndicator(p),`${p.method==='Chèque'?`<button data-print-payment="${p.id}">Imprimer</button>`:''}${state.currentUser.role==='admin'?`${p.active!==false&&paymentHasActiveCharge(p)?`<button data-edit-payment="${p.id}" class="secondary">Modifier</button>`:''}<button data-attach-payment="${p.id}" class="secondary">Joindre signé</button>${adminRecordActions('expensePayments',p.id,false)}${p.active!==false&&paymentHasActiveCharge(p)&&p.method==='Chèque'&&!paymentIsPaid(p)?`<button data-validate-payment="${p.id}">Valider l’encaissement</button>`:''}`:''}`,esc(p.updatedBy||p.createdBy)]))}</div>`;
 return html;
}
async function paymentAttachment(file){
 if(!file?.size)throw Error('Choisissez un document');if(file.size>5*1024*1024)throw Error('Maximum 5 Mo');
 const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Lecture du document impossible'));reader.readAsDataURL(file);});
 return {name:file.name,mime:file.type,base64};
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const find=id=>state.expensePayments.find(p=>p.id===Number(id));
 if(b.dataset.lifecycleExpense){lifecycleExpense=state.expenses.find(x=>x.id===Number(b.dataset.lifecycleExpense));render();$('#expense-lifecycle input').focus();$('#expense-lifecycle').scrollIntoView({behavior:'smooth',block:'center'});}
 if(b.id==='cancel-expense-lifecycle'){lifecycleExpense=null;render();}
 if(b.dataset.editPayment){editingPayment={...find(b.dataset.editPayment)};validationPayment=attachmentPayment=printPayment=null;render();}
 if(b.id==='cancel-payment'){editingPayment=null;render();}
 if(b.dataset.attachPayment){attachmentPayment=find(b.dataset.attachPayment);validationPayment=printPayment=null;render();}
 if(b.dataset.validatePayment){validationPayment=find(b.dataset.validatePayment);attachmentPayment=printPayment=null;render();}
 if(b.dataset.printPayment){printPayment=find(b.dataset.printPayment);attachmentPayment=validationPayment=null;render();}
 if(b.id==='cancel-payment-action'){attachmentPayment=validationPayment=printPayment=null;render();}
});
document.addEventListener('submit',async e=>{
 if(!['attach-payment','validate-payment','print-payment','expense-lifecycle'].includes(e.target.id))return;
 e.preventDefault();e.stopImmediatePropagation();const button=e.target.querySelector('button');button.disabled=true;
 try{
 const data=Object.fromEntries(new FormData(e.target));
 if(e.target.id==='expense-lifecycle'){
 const expense=lifecycleExpense;await api('expenses',{id:expense.id,action:'setActive',active:!expenseIsActive(expense),expectedActive:expenseIsActive(expense),reason:data.reason});lifecycleExpense=null;await load();
 }else if(e.target.id==='print-payment'){
 if(!data.beneficiary.trim())throw Error('Bénéficiaire obligatoire');
 const p=printPayment;$('#print').innerHTML=chequePrintMarkup({amount:p.amount,beneficiary:data.beneficiary,date:p.chequeDueDate,template:data.chequeTemplate,offsetX:data.offsetX,offsetY:data.offsetY},esc);window.print();
 }else{
 const p=e.target.id==='attach-payment'?attachmentPayment:validationPayment;
 const body={id:p.id,expectedUpdatedAt:p.updatedAt||p.createdAt,action:e.target.id==='attach-payment'?'attachment':'validate'};
 if(body.action==='attachment')body.attachment=await paymentAttachment(data.attachmentFile);else body.clearedDate=data.clearedDate;
 await api('expensePayments',body);attachmentPayment=validationPayment=null;await load();
 }
 }catch(error){$('#notice').textContent=error.message;}finally{button.disabled=false;}
},true);

let attachmentPreviewUrl=null,attachmentPreviewRequest=null;
function clearAttachmentPreview(){
 attachmentPreviewRequest?.abort();attachmentPreviewRequest=null;
 document.querySelector('#attachment-preview-content').replaceChildren();
 if(attachmentPreviewUrl){URL.revokeObjectURL(attachmentPreviewUrl);attachmentPreviewUrl=null;}
}
document.addEventListener('click',async e=>{
 const close=e.target.closest('#close-attachment-preview');const dialog=document.querySelector('#attachment-preview');
 if(close){dialog.close();return;}
 const button=e.target.closest('[data-view-attachment]');if(!button)return;
 clearAttachmentPreview();dialog.showModal();const content=document.querySelector('#attachment-preview-content');content.textContent='Chargement du document…';
 const request=new AbortController();attachmentPreviewRequest=request;
 try{
 const response=await fetch('/api/attachments/'+button.dataset.viewAttachment,{signal:request.signal});
 if(response.status===401){dialog.close();location.replace('/login');return;}
 if(!response.ok)throw Error('Impossible d’ouvrir la pièce jointe.');
 const blob=await response.blob();if(request.signal.aborted)return;
 if(!['application/pdf','image/jpeg','image/png'].includes(blob.type))throw Error('Format non pris en charge pour la consultation.');
 attachmentPreviewUrl=URL.createObjectURL(blob);
 const element=document.createElement(blob.type==='application/pdf'?'iframe':'img');
 element.src=attachmentPreviewUrl;
 if(blob.type==='application/pdf')element.title='Aperçu du justificatif PDF';else element.alt='Justificatif du paiement';
 content.replaceChildren(element);
 }catch(error){if(error.name!=='AbortError')content.textContent=error.message;}
});
document.querySelector('#attachment-preview').addEventListener('close',clearAttachmentPreview);

document.addEventListener('change',e=>{if(e.target.name==='chequeTemplate'){const cdm=e.target.value==='cdm';e.target.form.querySelector('[name="words"]').value=cdm?amountToArabicWords(printPayment.amount):amountToWords(printPayment.amount,state.settings.currency||'MAD');e.target.form.querySelector('[name="city"]').value=cdm?'الرباط':'Rabat';}});

let fuelEdit=null,fuelFilters={from:'',to:''};
function renderFuel(){const record=fuelEdit,fuel=record?.fuel||{},payment=state.expensePayments.find(p=>p.expenseId===record?.id&&p.fuelPayment),rows=state.expenses.filter(e=>e.fuel&&(!fuelFilters.from||e.date>=fuelFilters.from)&&(!fuelFilters.to||e.date<=fuelFilters.to)),active=rows.filter(e=>e.active!==false),total=active.reduce((s,e)=>s+e.amountCents,0),litres=active.reduce((s,e)=>s+e.fuel.litres,0);return `<div class="panel"><h3>${record?'Modifier le plein':'Enregistrer un plein de gasoil'}</h3><form id="fuel-form">${field('date','Date du plein','date',record?.date||chargeDate())}${field('amount','Montant total payé (MAD)','number',record?.amount??'')}${field('unitPrice','Prix d’achat par litre (MAD/L)','number',fuel.unitPrice??'')}<label>Quantité calculée (litres)<input id="fuel-litres" readonly value="${fuel.litres??''}"></label>${field('vehicle','Voiture / immatriculation','text',fuel.vehicle)}${field('station','Station','text',fuel.station)}<label>Mode de paiement<select name="method">${['Espèces','Carte','Virement','App banque'].map(m=>`<option ${m===payment?.method?'selected':''}>${m}</option>`).join('')}</select></label><label>Banque si carte / virement<select name="bankId"><option value="">Choisir</option>${state.banks.filter(b=>b.active!==false).map(b=>`<option value="${b.id}" ${b.id===payment?.bankId?'selected':''}>${esc(b.name)}</option>`).join('')}</select></label>${field('reference','Référence du ticket','text',record?.reference)}${field('notes','Notes','text',record?.notes)}${record?field('reason','Motif de correction obligatoire'):''}<button>Enregistrer le plein payé</button><button type="button" id="fuel-cancel" class="secondary">Annuler</button><p id="fuel-error" role="alert"></p></form><p>Litres = montant total ÷ prix du litre. Le plein est enregistré comme charge payée et déduit de la caisse ou de la banque choisie.</p></div><div class="panel"><h3>Consommation et historique des pleins</h3><form id="fuel-filter-form">${field('from','Du','date',fuelFilters.from)}${field('to','Au','date',fuelFilters.to)}<button>Filtrer</button></form><div class="cards"><div class="card">Gasoil payé<strong>${money(total/100)}</strong></div><div class="card">Quantité achetée<strong>${litres.toFixed(3)} L</strong></div><div class="card">Prix moyen / litre<strong>${litres?money(total/100/litres):'—'}</strong></div></div>${table(['Date','Voiture','Station','Montant','Prix / litre','Litres','État','Actions'],rows.map(e=>[esc(e.date),esc(e.fuel.vehicle),esc(e.fuel.station),money(e.amount),money(e.fuel.unitPrice),e.fuel.litres.toFixed(3)+' L',e.active===false?'Désactivé':'Payé',['admin','jumia_delegate'].includes(state.currentUser.role)?`${e.active!==false?`<button class="secondary" data-fuel-edit="${e.id}">Modifier</button>`:''}<button class="secondary" data-fuel-toggle="${e.id}">${e.active===false?'Réactiver':'Supprimer'}</button>`:'']))}<p>Les frais de transport affectés aux commandes servent au calcul de leur marge. Ne ressaisissez pas le même plein comme une seconde charge.</p></div>`;}
document.addEventListener('input',e=>{if(e.target.form?.id!=='fuel-form')return;const form=e.target.form,amount=Number(form.elements.amount.value),price=Number(form.elements.unitPrice.value);$('#fuel-litres').value=amount>0&&price>0?(amount/price).toFixed(3):'';});
document.addEventListener('submit',async e=>{if(!['fuel-form','fuel-filter-form'].includes(e.target.id))return;e.preventDefault();e.stopImmediatePropagation();const data=Object.fromEntries(new FormData(e.target));if(e.target.id==='fuel-filter-form'){fuelFilters={from:data.from,to:data.to};render();return;}const button=e.target.querySelector('button');button.disabled=true;try{await api('fuelExpenses',{...data,amount:Number(data.amount),unitPrice:Number(data.unitPrice),bankId:Number(data.bankId),...(fuelEdit?{id:fuelEdit.id,expectedRecord:JSON.stringify(fuelEdit)}:{})});fuelEdit=null;await load();$('#notice').textContent='Plein enregistré avec sa quantité et son paiement.';}catch(error){$('#fuel-error').textContent=error.message;}finally{button.disabled=false;}},true);
document.addEventListener('click',async e=>{const button=e.target.closest('[data-fuel-edit], [data-fuel-toggle], #fuel-cancel');if(!button)return;try{if(button.id==='fuel-cancel'){fuelEdit=null;render();return;}const record=state.expenses.find(e=>e.id===Number(button.dataset.fuelEdit||button.dataset.fuelToggle));if(button.dataset.fuelEdit){fuelEdit=record;render();return;}const reason=prompt('Motif obligatoire');if(!reason?.trim())return;await api('fuelExpenses',{id:record.id,expectedRecord:JSON.stringify(record),action:'setActive',active:record.active===false,reason});fuelEdit=null;await load();}catch(error){$('#notice').textContent=error.message;}});
