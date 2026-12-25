const {validateProductQuantity}=require('./public/product-quantity');
const {assertUniquePurchaseReference}=require('./public/purchase-reference');
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
function setupRecordAudit(db){db.exec('CREATE TABLE IF NOT EXISTS record_audit(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,record_id INTEGER NOT NULL,action TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,reason TEXT NOT NULL,before_data TEXT NOT NULL,after_data TEXT NOT NULL)');}
function auditRecord(db,kind,before,after,user,action,reason){db.prepare('INSERT INTO record_audit(kind,record_id,action,actor,at,reason,before_data,after_data) VALUES(?,?,?,?,?,?,?,?)').run(kind,before.id,action,user.name,new Date().toISOString(),reason||'',JSON.stringify(before),JSON.stringify(after));}
function handleRecordAdmin({db,body,user,list,save}){
 const allowed=['products','clients','suppliers','documents','cheques','movements','expenses','expensePayments','banks','inventories'];
 if(!allowed.includes(body.kind)||!Number.isSafeInteger(body.id)||!['modify','setActive'].includes(body.action))throw Error('Opération invalide');
 if(typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>1000)throw Error('Motif obligatoire');
 db.exec('BEGIN IMMEDIATE');try{
 const kind=body.kind,old=list(kind).find(x=>x.id===body.id);if(!old)throw Error('Élément introuvable');
 if(JSON.stringify(old)!==body.expectedRecord)throw Error('Cet élément a changé. Rechargez la page avant de modifier.');
 let updated={...old},refundCorrection=null,operationCorrection=null;
 if(body.action==='setActive'){
 if(typeof body.active!=='boolean'||body.active===(old.active!==false))throw Error('État invalide');updated.active=body.active;
 }else{
 const data=body.data||{};
 if(kind==='expenses'){
 if(typeof data.label!=='string'||!data.label.trim()||typeof data.category!=='string'||!data.category.trim()||!validDate(data.date)||!Number.isFinite(data.amount)||data.amount<=0||!Number.isSafeInteger(Math.round(data.amount*100))||Math.abs(data.amount*100-Math.round(data.amount*100))>0.00001)throw Error('Charge invalide');
 const reserved=list('expensePayments').filter(p=>p.expenseId===old.id&&p.active!==false).reduce((s,p)=>s+p.amountCents,0);
 if(Math.round(data.amount*100)<reserved)throw Error('Le montant ne peut pas être inférieur aux paiements actifs déjà enregistrés');
 const supplier=data.supplierId?list('suppliers').find(x=>x.id===data.supplierId):null;if(data.supplierId&&!supplier)throw Error('Fournisseur introuvable');
 Object.assign(updated,{label:data.label.trim(),category:data.category.trim(),date:data.date,amount:data.amount,amountCents:Math.round(data.amount*100),supplierId:supplier?.id||null,supplierName:supplier?.name||'',reference:String(data.reference||''),notes:String(data.notes||'')});
 }else if(kind==='documents'){
 if(!Array.isArray(data.lines)||!data.lines.length||!Number.isFinite(data.tax)||data.tax<0||data.tax>100)throw Error('Document invalide');
 if(data.date!==undefined&&!validDate(data.date))throw Error('Date de vente invalide');
 const lines=data.lines.map(l=>{const product=list('products').find(p=>p.id===l.productId);if(!product||!Number.isFinite(l.qty)||l.qty<=0||!Number.isFinite(l.price)||l.price<0)throw Error('Ligne invalide');validateProductQuantity(product,l.qty);return {productId:product.id,name:product.name,qty:l.qty,price:l.price};});
 const client=data.clientId?list('clients').find(c=>c.id===data.clientId):null;if(data.clientId&&!client)throw Error('Client introuvable');
 Object.assign(updated,{date:data.date??old.date,lines,tax:data.tax,clientId:client?.id||null,clientName:client?.name||'Client comptoir',total:lines.reduce((s,l)=>s+l.qty*l.price,0)*(1+data.tax/100)});
 const previousMode=old.operationMode||(old.type==='Retour'?'returnCredit':old.type==='Devis'?'quote':'credit');
 if(data.operationMode!==undefined&&data.operationMode!==previousMode){
 if(old.active===false)throw Error('Réactivez cette opération avant de changer son mode');
 const {normalizeClientOperation}=require('./client-operation'),operation=normalizeClientOperation({...updated,...data},list);
 const returnConversion=old.type==='Facture'&&operation.mode==='returnCredit';if(operation.type!==old.type&&!returnConversion)throw Error('Conservez le type de document');if(returnConversion&&data.confirmReturnConversion!==true)throw Error('Confirmez la conversion de la facture en Retour Crédit');
 const payments=list('settlements').filter(p=>p.side==='client'&&(p.sourceDocumentId===old.id||(p.allocations||[]).some(a=>a.billId===old.id)));
 if(JSON.stringify(payments)!==data.expectedPayments)throw Error('Les règlements ont changé. Rouvrez le formulaire');
 const active=payments.filter(p=>p.active!==false);
 if(active.some(p=>p.automaticOperation!==true||p.sourceDocumentId!==old.id||p.allocations?.length!==1||p.allocations[0].billId!==old.id))throw Error('Corrigez les règlements séparés avant de changer le mode');
 if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='bank_matches'").get()&&active.some(p=>db.prepare("SELECT 1 FROM bank_matches WHERE target_kind='settlements' AND target_id=?").get(p.id)))throw Error('Corrigez le rapprochement bancaire avant de changer le mode');
 if(data.adjustReturnRefund)throw Error('Changez le mode sans cocher la correction du remboursement');
 Object.assign(updated,operation.fields);operationCorrection={operation,payments:active};
 }

 }else if(kind==='movements'){
 if(data.date!==undefined&&!validDate(data.date))throw Error('Date du bon fournisseur invalide');const purchase=require('./purchase').purchaseDocument(data,list('products'),old),lines=purchase.lines;
 const supplier=data.supplierId?list('suppliers').find(x=>x.id===data.supplierId):null;if(data.supplierId&&!supplier)throw Error('Fournisseur introuvable');
 Object.assign(updated,{...purchase,date:data.date??old.date,name:lines.map(l=>l.name).join(', '),supplierId:supplier?.id||null,reference:String(data.reference||''),supplierName:supplier?.name||''});
 }else if(kind==='inventories'){
 const product=list('products').find(p=>p.id===old.productId);if(!product||!Number.isFinite(data.counted)||data.counted<0)throw Error('Quantité comptée invalide');validateProductQuantity(product,data.counted);
 const delta=data.counted-old.previousStock;Object.assign(updated,{counted:data.counted,delta});
 }else if(kind==='cheques'){
 if(typeof data.beneficiary!=='string'||!data.beneficiary.trim()||!Number.isFinite(data.amount)||data.amount<=0||!validDate(data.date))throw Error('Chèque invalide');
 Object.assign(updated,{beneficiary:data.beneficiary.trim(),amount:data.amount,date:data.date,reference:String(data.reference||''),city:'Rabat',words:require('./public/amount-words').amountToWords(data.amount)});
 }else throw Error('Utilisez le formulaire Modifier de cet élément');
 }
 if(kind==='movements')assertUniquePurchaseReference(list('movements'),updated,old.id);
 if(kind==='documents'&&body.action==='modify'&&body.data?.adjustReturnRefund===true){const payment=require('./public/return-refund').linkedCashRefund(old,list('settlements'));if(!payment||JSON.stringify(payment)!==body.data.expectedRefund)throw Error('Le remboursement lié a changé ou ne peut pas être corrigé automatiquement. Rouvrez le formulaire.');if(updated.clientId!==old.clientId)throw Error('Conservez le client du remboursement lié.');const amountCents=Math.round(updated.total*100);if(!Number.isSafeInteger(amountCents)||amountCents<0)throw Error('Montant du remboursement invalide');refundCorrection={before:payment,after:{...payment,amount:amountCents/100,amountCents,allocations:[{...payment.allocations[0],amountCents:-amountCents}],active:amountCents>0,updatedBy:user.name,updatedAt:new Date().toISOString()}};}
 if(['movements','documents'].includes(kind)){
 const side=kind==='movements'?'supplier':'client';const allocations=list('settlements').filter(p=>p.side===side&&p.active!==false&&p.id!==refundCorrection?.before.id&&!operationCorrection?.payments.some(x=>x.id===p.id)).flatMap(p=>p.allocations).filter(a=>a.billId===old.id);
 if(allocations.length){if(updated.active===false)throw Error('Désactivez les règlements liés avant de désactiver ce bon');if(Math.abs(allocations.reduce((n,a)=>n+a.amountCents,0))>Math.round((updated.total||0)*100))throw Error('Le total ne peut pas être inférieur aux règlements liés');const key=side==='supplier'?'supplierId':'clientId';if((old[key]||0)!==(updated[key]||0))throw Error('Désactivez les règlements liés avant de changer le tiers');}
 }
 if(kind==='expensePayments'&&updated.active!==false){
 const expense=list('expenses').find(x=>x.id===updated.expenseId);if(!expense||expense.active===false)throw Error('Réactivez la charge avant son paiement');
 const other=list('expensePayments').filter(p=>p.id!==old.id&&p.expenseId===old.expenseId&&p.active!==false).reduce((s,p)=>s+p.amountCents,0);if(other+old.amountCents>expense.amountCents)throw Error('Le paiement dépasse le reste à payer');
 }
 const stockEffects=record=>{
 if(record.active===false)return [];
 if(kind==='documents'&&['Facture','Retour'].includes(record.type))return record.lines.map(l=>[l.productId,(record.type==='Retour'?1:-1)*l.qty]);
 if(kind==='movements'&&record.status!=='pending')return (record.lines||[record]).map(l=>[l.productId,l.qty]);
 if(kind==='inventories')return [[record.productId,record.delta]];
 return [];
 };
 const differences=new Map();for(const [id,q] of stockEffects(old))differences.set(id,(differences.get(id)||0)-q);for(const [id,q] of stockEffects(updated))differences.set(id,(differences.get(id)||0)+q);
 for(const [id,delta] of differences){if(!delta)continue;const product=list('products').find(p=>p.id===id);if(!product||delta<0&&product.stock+delta<0&&!(kind==='documents'&&['Facture','Retour'].includes(updated.type)))throw Error('Stock insuffisant pour cette modification');save('products',{...product,stock:product.stock+delta},id);}
 if(operationCorrection){
 for(const payment of operationCorrection.payments){const after={...payment,active:false,updatedAt:new Date().toISOString(),updatedBy:user.name};save('settlements',after,payment.id);auditRecord(db,'settlements',payment,after,user,'Correction mode de paiement',body.reason.trim());}
 const id=require('./client-operation').createClientOperationPayment({operation:operationCorrection.operation,document:updated,id:old.id,user,save});
 if(id){const after=list('settlements').find(p=>p.id===id);auditRecord(db,'settlements',{id},after,user,'Nouveau règlement après correction',body.reason.trim());}
 }
 if(refundCorrection){save('settlements',refundCorrection.after,refundCorrection.before.id);auditRecord(db,'settlements',refundCorrection.before,refundCorrection.after,user,'Correction remboursement retour',body.reason.trim());}updated.updatedAt=new Date().toISOString();updated.updatedBy=user.name;save(kind,updated,old.id);auditRecord(db,kind,old,updated,user,body.action==='setActive'?(updated.active?'Réactivation':'Désactivation'):'Modification',body.reason.trim());db.exec('COMMIT');return {id:old.id};
 }catch(e){db.exec('ROLLBACK');throw e;}
}
module.exports={setupRecordAudit,auditRecord,handleRecordAdmin};
