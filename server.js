const {createTelegramConnection}=require('./telegram-connection');
const {createTelegramPrivateImport}=require('./telegram-private-import');
const {createTelegramImport}=require('./telegram-import');
const {createPersonalLoans}=require('./personal-loans');
const {normalizeFinanceCategorySettings}=require('./public/finance-categories');
const {createBankImportService}=require('./bank-import');
const {createBeautyMarketImport}=require('./beautymarket-import');
const {normalizePricingFeeSettings,readJumiaPricingFees}=require('./jumia-pricing-fees');
const {createPriceControl}=require('./jumia-price-control');
const {createRuptureActions}=require('./jumia-rupture-actions');
const {createProductStatusTest}=require('./jumia-product-status-test');
const {createJumiaRuptureEmail}=require('./jumia-rupture-email');
const {createJumiaOrderEmail}=require('./jumia-order-email');
const {createOrderSync}=require('./jumia-api-order-sync');
const {createOrderCheck}=require('./jumia-api-order-check');
const {createJumiaCatalog}=require('./jumia-api-catalog');
const {connectionKey,createJumiaConnection}=require('./jumia-api-connection');
const {createSupplierAlertMailer,createSupplierStockEmail}=require('./supplier-stock-email');
const {readProductAudit}=require('./product-audit');
const {productQuantityMode,validateProductQuantity}=require('./public/product-quantity');
const {assertUniquePurchaseReference}=require('./public/purchase-reference');
const {handleReportUpdate}=require('./jumia-report-update');
const {productType,telegramProductUrl}=require('./public/product-type');
const {supplierUrl,createSupplierStock}=require('./supplier-stock');
const {invoicePdf}=require('./invoice-pdf');
const {readSalesHistory}=require('./sales-history');
const {setupLoginHistory,recordLogin,recordVisit,readLoginHistory}=require('./login-history');
const {googleSessionCompleteHtml}=require('./google-session-complete');
const {verifyEmail,resendVerification}=require('./email-verification');
const {googleLoginProblem,setupGoogleLogin,createGoogleLogin,resolveGoogleAccount,enrollmentProfile,completeGoogleRegistration}=require('./google-login');
const googleLogin=createGoogleLogin();
const {setupAccountAccess,normalizeEmail,normalizePhone,registerAccount,reviewAccount,requestPasswordReset,resetPassword,publicAuthLimiter}=require('./account-access');
const {createResetMailer}=require('./password-reset-mail');
const resetMailer=createResetMailer();
const allowPublicAuth=publicAuthLimiter();
const {principalJumiaState}=require('./principal-jumia-state');
const {saveTariffs,handleBilling}=require('./delivery-pricing');
const {setupDeliveryRequests,handleDeliveryRequest,deliveryDocument}=require('./jumia-delivery-requests');
const {getRelease,versionHtml}=require('./app-release');
const appRelease=getRelease(__dirname);
const {workspaceState,handleWorkspace}=require('./jumia-delegate-workspace');
const {readProductImage}=require('./product-image');
const {handleDelegateSupplier,handleDelegatePurchase,handleDelegateProduct}=require('./delegate-purchases');
const {setupDelegateAccess,isJumiaDelegate,assignedStores,delegateState,delegateMutation,catalogNotifications,markCatalogSeen,delegateAvailability}=require('./jumia-delegate');
const {analyzeFuelOrders}=require('./jumia-fuel-analysis');
const {handleFuel}=require('./fuel');
const {handleJumiaPayout}=require('./jumia-payouts');
const {handleCatalog}=require('./jumia-catalog-import');
const {setupBrands,handleBrands}=require('./brands');
const {handleOrderImport}=require('./jumia-order-import');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {DatabaseSync, backup} = require('node:sqlite');
const crypto = require('node:crypto');
const {handleJumia}=require('./jumia');
const {handleSettlement}=require('./settlements');
const {normalizeClientOperation,clientOperationFingerprint,createClientOperationPayment}=require('./client-operation');
const {purchaseLines,purchaseDocument}=require('./purchase');
const {stockBreakdown,catalogueStock,initializeStock}=require('./stock');
const {setupRecordAudit,auditRecord,handleRecordAdmin}=require('./record-admin');
const {amountToWords}=require('./public/amount-words');
const {setupRecurring,syncRecurring}=require('./recurring');
const username = process.env.ADMIN_USER;
const password = process.env.ADMIN_PASSWORD;
const localOnly = process.env.ALLOW_LOCAL_NO_AUTH === '1' && (!process.env.HOST || process.env.HOST === '127.0.0.1');
const scrypt = require('node:util').promisify(crypto.scrypt);
async function hashPassword(value,salt=crypto.randomBytes(16).toString('hex')) {
 return salt+':'+(await scrypt(value,salt,64)).toString('hex');
}
async function verifyPassword(value,stored) {
 const [salt,hash]=stored.split(':');
 const candidate=await scrypt(value,salt,64);
 return crypto.timingSafeEqual(candidate,Buffer.from(hash,'hex'));
}
const failures = new Map();
const {createSessions,IDLE_MS:sessionLifetime}=require('./auth-sessions');
fs.mkdirSync(path.join(__dirname,'data'),{recursive:true});
const databasePath = path.resolve(process.env.DB_PATH || path.join(__dirname,'data/stock.db'));
const db = new DatabaseSync(databasePath);
const sessions=createSessions({db});
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','user')), active INTEGER NOT NULL DEFAULT 1);`);
setupDelegateAccess(db);
setupAccountAccess(db);
setupGoogleLogin(db);
setupLoginHistory(db);
const initialization=(async()=>{
 if(!localOnly && !db.prepare('SELECT id FROM users LIMIT 1').get()) {
 if(!username || !password || password.length<16) throw Error('Configurer ADMIN_USER et ADMIN_PASSWORD (16 caractères minimum).');
 const hash=await hashPassword(password);
 db.prepare('INSERT INTO users(username,name,password_hash,role) VALUES(?,?,?,?)').run(username.trim(),username.trim(),hash,'admin');
 }
})();
const publicUser=user=>({id:user.id,username:user.username,name:user.name,role:isJumiaDelegate(user)?'jumia_delegate':user.role,storeIds:assignedStores(user),email:user.email||'',emailVerified:!!user.email_verified,phone:user.phone||'',whatsapp:user.whatsapp||'',approvalStatus:user.approval_status||'approved',requestedAt:user.requested_at||'',active:!!user.active});
function revokeUser(id){sessions.revokeUser(id);}
setupRecurring(db);
syncRecurring(db);
setInterval(()=>{try{syncRecurring(db);}catch(e){console.error('Charges périodiques :',e.message);}},60*1000).unref();
setupBrands(db);
db.exec('CREATE TABLE IF NOT EXISTS personal_image_owners(image_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS product_images(id INTEGER PRIMARY KEY,name TEXT NOT NULL,mime TEXT NOT NULL,content BLOB NOT NULL)');
setupDeliveryRequests(db);
db.exec('CREATE TABLE IF NOT EXISTS payment_attachments(id INTEGER PRIMARY KEY,name TEXT NOT NULL,mime TEXT NOT NULL,content BLOB NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS expense_lifecycle_history(id INTEGER PRIMARY KEY,expense_id INTEGER NOT NULL,action TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,snapshot TEXT NOT NULL)');
setupRecordAudit(db);
initializeStock(db);
const backupDir = process.env.BACKUP_DIR || path.join(path.dirname(databasePath), 'backups');
let backingUp = false;
async function dailyBackup() {
 if (backingUp) return;
 backingUp = true;
 try {
 fs.mkdirSync(backupDir,{recursive:true,mode:0o700});
 const day = new Date().toISOString().slice(0,10);
 const target = path.join(backupDir,`stock-${day}.db`);
 if (!fs.existsSync(target)) {
 const temporary = target + '.tmp';
 await backup(db, temporary);
 fs.chmodSync(temporary,0o600);
 fs.renameSync(temporary,target);
 }
 const files = fs.readdirSync(backupDir).filter(f=>/^stock-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().reverse();
 for (const file of files.slice(30)) fs.unlinkSync(path.join(backupDir,file));
 } catch (error) { console.error('Sauvegarde échouée :',error.message); }
 finally { backingUp = false; }
}
initialization.then(dailyBackup).catch(()=>{});
setInterval(dailyBackup,60*60*1000).unref();
const rawList = kind => db.prepare('SELECT id,data FROM records WHERE kind=? ORDER BY id DESC').all(kind).map(r=>({ ...JSON.parse(r.data),id:r.id}));
const list=kind=>{const records=rawList(kind);if(kind!=='products')return records;const movements=rawList('movements'),documents=rawList('documents'),inventories=rawList('inventories'),orders=rawList('jumiaOrders'),purchases=rawList('delegatePurchases');return catalogueStock(records,movements,documents,inventories,orders,purchases);};
const jumiaConnection=createJumiaConnection({db,key:connectionKey(databasePath+'.jumia-key')});
const jumiaApiCatalog=createJumiaCatalog({db,list,save,connection:jumiaConnection,users:()=>db.prepare('SELECT id,role,active,access_profile,jumia_store_ids FROM users').all()});
const jumiaProductStatusTest=createProductStatusTest({db,list,catalog:jumiaApiCatalog,connection:jumiaConnection});
const beautyMarketBestsellers=require('./beautymarket-bestsellers').createBeautyMarketBestsellers({db,list,save});
const beautyMarketBrands=require('./beautymarket-brands').createBeautyMarketBrands({db,importer:beautyMarketBestsellers.importProduct});
const supplierBrandCatalog=require('./supplier-brand-catalog').createSupplierBrandCatalog({db,list,save});
const jumiaMarket=require('./jumia-market').createJumiaMarket({db});jumiaMarket.start();
const jumiaRestrictions=require('./jumia-restrictions').createRestrictions({db});
const articleAI=require('./article-ai').createArticleAI({db,list,key:connectionKey(databasePath+'.article-ai-key')});
const articleJumiaSource=require('./article-jumia-source').createArticleJumiaSource({db,list});
const jumiaCampaign=require('./jumia-campaign').createCampaign({db,list,stores:()=>principalJumiaState(list,db.prepare('SELECT access_profile,jumia_store_ids FROM users').all()).read('jumiaStores')});
const beautyMarketImport=createBeautyMarketImport({db,list,save,catalog:jumiaApiCatalog,connection:jumiaConnection,articleSource:articleJumiaSource,generatedImages:articleAI.generatedImages});
const jumiaListingState=require('./jumia-listing-state').createListingState({db,list,save,catalog:jumiaApiCatalog,connection:jumiaConnection});
const jumiaExcelReconcile=require('./jumia-excel-reconcile').createExcelReconcile({db,list,save,catalog:jumiaApiCatalog,connection:jumiaConnection});
const jumiaListingContent=require('./jumia-listing-content').createListingContent({db,list,save,catalog:jumiaApiCatalog,connection:jumiaConnection});
const jumiaListingPrice=require('./jumia-listing-price').createListingPrice({db,list,catalog:jumiaApiCatalog,connection:jumiaConnection});
const jumiaBatch=require('./jumia-batch').createJumiaBatch({db,list,service:beautyMarketImport,ai:articleAI,resolveUser:user=>localOnly?{id:0,name:'Développement local',role:'admin',active:1}:db.prepare('SELECT * FROM users WHERE id=?').get(user.id)});
let personalLoans;
const bankImport=createBankImportService({db,list,onPersonalLoan:(user,body)=>personalLoans.handle(user,body,false),onPersonalLoanChoices:user=>personalLoans.read(user)});
const personalFinance=bankImport.personalFinance;
personalLoans=createPersonalLoans({db,list,bankImport});
const jumiaOrderEmails=createJumiaOrderEmail({db,list,catalog:jumiaApiCatalog,mailer:createSupplierAlertMailer()});
setInterval(()=>jumiaOrderEmails.flush().catch(()=>{}),60000).unref();
const jumiaOrderSync=createOrderSync({db,list,save,catalog:jumiaApiCatalog,connection:jumiaConnection,onCreated:jumiaOrderEmails.created});
const jumiaOrderCheck=createOrderCheck({db,list,catalog:jumiaApiCatalog,connection:jumiaConnection,sync:jumiaOrderSync});
const dailyOrderUsers=()=>db.prepare("SELECT id,name,role,active,access_profile,jumia_store_ids FROM users WHERE active=1").all();
setInterval(()=>jumiaOrderCheck.daily(dailyOrderUsers(),undefined,{auto:true}).catch(error=>console.error('Synchronisation commandes Jumia :',error.message)),60000).unref();
setTimeout(()=>jumiaOrderCheck.daily(dailyOrderUsers(),undefined,{auto:true}).catch(()=>{}),10000).unref();
const supplierEmails=createSupplierStockEmail({db,list,mailer:createSupplierAlertMailer()});
const telegramImport=createTelegramImport({db,list,save});
const telegramConnection=createTelegramConnection({db,key:connectionKey(databasePath+'.telegram-key'),onReset:id=>telegramPrivateImport.clearUser(id)});
const telegramPrivateImport=createTelegramPrivateImport({db,list,save,connection:telegramConnection});
let automaticRupture=null;
const supplierStock=createSupplierStock({db,list,onResult:result=>{try{supplierEmails.observe(result);}finally{automaticRupture?.schedule({productId:result.productId,productKind:'products'});}}});
const restockActivation=require('./jumia-restock-activation').createRestockActivation({db,list,save,catalog:jumiaApiCatalog,connection:jumiaConnection,suppliers:supplierStock});
const delegateSupplierStock=createSupplierStock({db,namespace:'delegate_',onResult:result=>automaticRupture?.schedule({productId:result.productId,productKind:'delegateProducts'}),list:kind=>kind==='products'?list('delegateProducts').map(p=>p.supplierUrl||p.parabudgetUrl||p.universparaUrl||p.beautymallUrl?{...p,productType:'PARA'}:p):list(kind)});
setInterval(()=>delegateSupplierStock.daily({maxAgeMs:2*60*60*1000}).catch(()=>{}),60*60*1000).unref();setTimeout(()=>delegateSupplierStock.daily({maxAgeMs:2*60*60*1000}).catch(()=>{}),3000).unref();
const jumiaPriceControl=createPriceControl({db,list,catalog:jumiaApiCatalog,connection:jumiaConnection,suppliers:supplierStock,preferences:jumiaOrderEmails.preferences,mailer:createSupplierAlertMailer()});
setInterval(()=>jumiaPriceControl.daily().catch(()=>{}),3600000).unref();
setTimeout(()=>jumiaPriceControl.daily().catch(()=>{}),60000).unref();
automaticRupture=require('./jumia-auto-rupture').createAutoRupture({db,list,save,catalog:jumiaApiCatalog,connection:jumiaConnection,suppliers:supplierStock,personalSuppliers:delegateSupplierStock,users:()=>db.prepare('SELECT * FROM users WHERE active=1').all()});automaticRupture.start();
const jumiaRuptureActions=createRuptureActions({db,list,catalog:jumiaApiCatalog,connection:jumiaConnection,suppliers:supplierStock});
const jumiaRuptureEmails=createJumiaRuptureEmail({db,list,catalog:jumiaApiCatalog,connection:jumiaConnection,suppliers:supplierStock,preferences:jumiaOrderEmails.preferences,mailer:createSupplierAlertMailer()});
setInterval(()=>jumiaRuptureEmails.run().catch(()=>{}),300000).unref();
setTimeout(()=>jumiaRuptureEmails.run().catch(()=>{}),30000).unref();
setInterval(()=>supplierStock.daily({maxAgeMs:7200000}).then(()=>supplierEmails.flush()).catch(()=>{}),60*60*1000).unref();
setTimeout(()=>supplierStock.daily({maxAgeMs:7200000}).then(()=>supplierEmails.flush()).catch(()=>{}),3000).unref();
const kinds = ['products','clients','suppliers','documents','cheques','movements','expenses','expensePayments','banks','inventories','settlements','accountOpenings','jumiaStores','jumiaOrders','jumiaHubs','jumiaReports','jumiaCategories','jumiaPayouts','delegateSuppliers','delegatePurchases','delegateProducts','jumiaDeliveryRequests','delegateDeliveryTariffs','delegateDeliveryBills'];
function save(kind,data,id){if(id) db.prepare('UPDATE records SET data=? WHERE id=? AND kind=?').run(JSON.stringify(data),id,kind);else id=Number(db.prepare('INSERT INTO records(kind,data) VALUES(?,?)').run(kind,JSON.stringify(data)).lastInsertRowid);return id;}
if(!db.prepare("SELECT value FROM app_metadata WHERE key='banks-defaults-v1'").get()){
 db.exec('BEGIN IMMEDIATE');try{
 for(const name of ['CDM','ATTIJARIWAFA BANK','BMCE'])save('banks',{name,account:'',rib:'',agency:'',active:true});
 db.prepare('INSERT INTO app_metadata VALUES(?,?)').run('banks-defaults-v1','1');db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
}
const server=http.createServer(async(req,res)=>{
 try {
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-GestStock-Release',appRelease.name);
 res.setHeader('X-GestStock-Assets-Version',appRelease.assetsVersion);
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Referrer-Policy','same-origin');
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/version'&&req.method==='GET'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(appRelease));}
 if(req.method==='GET'&&/^\/api\/ai-product-image\/[a-f0-9]{64}\.jpg$/.test(url.pathname)){const im=articleAI.generatedImage(url.pathname.split('/').pop());if(!im){res.writeHead(404);return res.end();}res.setHeader('Content-Type',im.mime);res.setHeader('Cache-Control','private, max-age=300');return res.end(im.bytes);}
 if(req.method==='GET'&&/^\/api\/jumia-article-image\/[a-f0-9]{64}(?:\.jpg)?$/.test(url.pathname)){const im=await articleJumiaSource.imageForJumia(url.pathname.split('/').pop());if(!im){res.writeHead(404);return res.end();}res.setHeader('Content-Type',im.mime);return res.end(im.bytes);}
 if (!['GET','HEAD'].includes(req.method) && (req.headers['sec-fetch-site']==='cross-site' || (req.headers.origin && new URL(req.headers.origin).host!==req.headers.host))) {
 res.writeHead(403);return res.end('Origine non autorisée');
 }
 const cookieName = localOnly || process.env.HOST==='127.0.0.1' ? 'geststock_session' : '__Host-geststock_session';
 const cookieOptions = `; HttpOnly; SameSite=Strict; Path=/${cookieName.startsWith('__Host-')?'; Secure':''}`;
 const token=(req.headers.cookie||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 const now=Date.now();
 sessions.cleanup();
 if(url.pathname==='/api/login' && req.method==='POST') {
 const address=req.socket.remoteAddress;
 for(const [key,value] of failures) if(now-value.start>60000) failures.delete(key);
 if((failures.get(address)?.count||0)>=20) {res.writeHead(429,{'Content-Type':'application/json','Retry-After':'60'});return res.end(JSON.stringify({error:'Trop de tentatives. Réessayez dans une minute.'}));}
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>4096)throw Error('Requête trop volumineuse');}
 const credentials=JSON.parse(raw||'{}');
 const user=db.prepare('SELECT * FROM users WHERE username=?').get(typeof credentials.username==='string'?credentials.username.trim():'');
 const valid=await verifyPassword(typeof credentials.password==='string'?credentials.password:'',user?.password_hash||('00000000000000000000000000000000:'+ '0'.repeat(128)));
 if(user&&valid&&user.approval_status!=='approved'){res.writeHead(403,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:user.approval_status==='pending'?'Votre compte est en attente de validation par l’administrateur.':'Votre inscription a été refusée. Contactez l’administrateur.'}));}
 if(user&&valid&&!user.email_verified){res.writeHead(403,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Confirmez votre email avec le lien reçu ou reconnectez-vous avec Google.'}));}
 if(!user || !user.active || !valid) {
 const entry=failures.get(address)||{start:now,count:0};entry.count++;failures.set(address,entry);
 res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Identifiants incorrects.'}));
 }
 recordLogin({db,user,method:'Mot de passe',req});const session=crypto.randomBytes(32).toString('hex');sessions.set(session,{expires:now+sessionLifetime,userId:user.id});
 res.setHeader('Set-Cookie',`${cookieName}=${session}; Max-Age=${sessionLifetime/1000}${cookieOptions}`);
 res.setHeader('Content-Type','application/json');return res.end('{}');
 }
 if(['/api/register','/api/forgot-password','/api/reset-password','/api/verify-email','/api/resend-verification','/api/google/profile','/api/google/register'].includes(url.pathname)&&req.method==='POST'){
 res.setHeader('Content-Type','application/json');const action=url.pathname.slice('/api/'.length),limit=['register','google/register','forgot-password','resend-verification'].includes(action)?5:20,windowMs=['register','google/register'].includes(action)?60*60*1000:15*60*1000;if(!allowPublicAuth(action+':'+req.socket.remoteAddress,limit,windowMs,now)){res.writeHead(429,{'Retry-After':String(Math.ceil(windowMs/1000))});return res.end(JSON.stringify({error:'Trop de tentatives. Réessayez plus tard.'}));}let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192)throw Error('Requête trop volumineuse');}const body=JSON.parse(raw||'{}');const result=action==='register'?await registerAccount({db,body,hashPassword,mailer:resetMailer}):action==='forgot-password'?await requestPasswordReset({db,body,mailer:resetMailer}):action==='verify-email'?verifyEmail({db,token:body.token}):action==='resend-verification'?await resendVerification({db,email:normalizeEmail(body.email,true),mailer:resetMailer}):action==='google/profile'?enrollmentProfile({db,token:body.token}):action==='google/register'?await completeGoogleRegistration({db,body,hashPassword}):await resetPassword({db,body,hashPassword,revokeUser});return res.end(JSON.stringify(result));
 }
 if(url.pathname==='/api/auth-options'&&req.method==='GET'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({google:googleLogin.ready}));}
 const googleCookieName=cookieName.startsWith('__Host-')?'__Host-geststock_google':'geststock_google',googleCookieOptions=`; HttpOnly; SameSite=Lax; Path=/${googleCookieName.startsWith('__Host-')?'; Secure':''}`;
 if(url.pathname==='/api/google/start'&&req.method==='GET'){if(!allowPublicAuth('google-start:'+req.socket.remoteAddress,20,15*60*1000,now)){res.writeHead(303,{Location:'/login?authError='+encodeURIComponent('Trop de tentatives Google. Réessayez plus tard.')});return res.end();}if(!googleLogin.ready){res.writeHead(303,{Location:'/login?authError='+encodeURIComponent('Connexion Google non configurée. Utilisez l’inscription par email.')});return res.end();}const flow=googleLogin.start({db});res.setHeader('Set-Cookie',`${googleCookieName}=${flow.state}; Max-Age=600${googleCookieOptions}`);res.writeHead(303,{Location:flow.url});return res.end();}
 if(url.pathname==='/api/google/callback'&&req.method==='GET'){res.setHeader('Set-Cookie',`${googleCookieName}=; Max-Age=0${googleCookieOptions}`);try{if(!googleLogin.ready)throw Error('Connexion Google non configurée.');const cookie=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(googleCookieName+'='))?.slice(googleCookieName.length+1);const profile=await googleLogin.callback({db,state:url.searchParams.get('state'),cookie,code:url.searchParams.get('code')});const result=await resolveGoogleAccount({db,profile,hashPassword,revokeUser});if(result.user){recordLogin({db,user:result.user,method:'Google',req});const session=crypto.randomBytes(32).toString('hex');sessions.set(session,{expires:Date.now()+sessionLifetime,userId:result.user.id});res.setHeader('Set-Cookie',[`${googleCookieName}=; Max-Age=0${googleCookieOptions}`,`${cookieName}=${session}; Max-Age=${sessionLifetime/1000}${cookieOptions}`]);res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Referrer-Policy','no-referrer');res.writeHead(200);return res.end(versionHtml(googleSessionCompleteHtml(),appRelease));}else res.writeHead(303,{Location:result.enrollment?'/login?google=1#google='+result.enrollment:'/login?authNotice='+encodeURIComponent(result.message)});return res.end();}catch(error){const problem=googleLoginProblem(error);console.error('Google OAuth : '+problem.code);res.writeHead(303,{Location:'/login?authError='+encodeURIComponent(problem.message)});return res.end();}}
 if(url.pathname==='/api/logout' && req.method==='POST') {
 sessions.delete(token);res.setHeader('Set-Cookie',`${cookieName}=; Max-Age=0${cookieOptions}`);res.setHeader('Content-Type','application/json');return res.end('{}');
 }
 const currentUser=localOnly?{id:0,name:'Développement local',username:'local',role:'admin',active:1}:db.prepare('SELECT * FROM users WHERE id=?').get(sessions.get(token)?.userId||-1);
 if(!localOnly && !currentUser?.active) sessions.delete(token);
 if(url.pathname==='/login' && req.method==='GET') {
 if((localOnly || sessions.has(token))&&!['reset','verify','google','authError','authNotice'].some(k=>url.searchParams.has(k))){res.writeHead(303,{Location:'/'});return res.end();}
 recordVisit({db,req,res,user:currentUser?.active?currentUser:null,page:'/login',secure:cookieName.startsWith('__Host-')});res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(versionHtml(fs.readFileSync(path.join(__dirname,'public/login.html'),'utf8'),appRelease));
 }
 const loginAsset=['/login.js','/google-complete.js','/style.css'].includes(url.pathname) && req.method==='GET';
 if(!localOnly && !sessions.has(token) && !loginAsset) {
 if(url.pathname.startsWith('/api/')){res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Session expirée. Veuillez vous reconnecter.'}));}
 res.writeHead(303,{Location:'/login'});return res.end();
 }
 if(url.pathname==='/api/session/activity'||url.pathname==='/api/session/status'){if(req.method==='POST')req.resume();if(url.pathname.endsWith('/activity')&&req.method!=='POST'||url.pathname.endsWith('/status')&&req.method!=='GET')throw Error('Méthode invalide');const session=localOnly?{expires:Date.now()+sessionLifetime}:url.pathname.endsWith('/activity')?sessions.touch(token):sessions.get(token);if(!session){res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Session expirée après 3 heures sans activité.'}));}if(!localOnly&&url.pathname.endsWith('/activity'))res.setHeader('Set-Cookie',`${cookieName}=${token}; Max-Age=${sessionLifetime/1000}${cookieOptions}`);res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({expiresAt:session.expires,idleMs:sessionLifetime}));}
 if(req.method==='GET'&&/^\/api\/product-audit\/\d+$/.test(url.pathname)){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(readProductAudit({db,list,user:currentUser,id:Number(url.pathname.split('/')[3]),query:url.searchParams})));}
 if(url.pathname==='/api/sales-history'&&req.method==='GET'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(readSalesHistory({user:currentUser,list,query:url.searchParams})));}
 if(url.pathname==='/api/login-history'&&req.method==='GET'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(readLoginHistory({db,user:currentUser,query:url.searchParams})));}
 if(url.pathname.startsWith('/api/')){
 res.setHeader('Content-Type','application/json');
 if(isJumiaDelegate(currentUser)){
 const permitted=(req.method==='GET'&&/^\/api\/delivery-documents\/\d+$/.test(url.pathname)&&!!deliveryDocument(db,Number(url.pathname.split('/')[3]),currentUser,list))||(req.method==='GET'&&['/api/jumiaConnection','/api/jumiaConnectionStatus','/api/state','/api/jumiaPriceControl','/api/jumiaAutoRupture','/api/jumiaRuptureActions','/api/jumiaProductStatusTest','/api/jumiaProductCheck','/api/jumiaOrderEmailPreferences','/api/supplierEmailPreferences','/api/jumiaBrands','/api/jumiaDelegateCatalogNotifications','/api/jumiaDelegateAvailability'].includes(url.pathname))||(req.method==='POST'&&['/api/jumiaListingContent','/api/jumiaListingState','/api/jumiaRestrictions','/api/articleAI','/api/jumiaOrderCheck','/api/jumiaCatalogConnection','/api/jumiaConnection','/api/supplierStock','/api/delegateSupplierStock','/api/jumiaPriceControl','/api/jumiaAutoRupture','/api/jumiaRuptureActions','/api/jumiaProductStatusTest','/api/jumiaProductCheck','/api/jumiaOrderEmailPreferences','/api/supplierEmailPreferences','/api/jumiaDelegateOrders','/api/jumiaDelegateListings','/api/jumiaDelegateStores','/api/jumiaDelegateImports','/api/jumiaDelegateStockExport','/api/jumiaDelegateWorkspace','/api/jumiaDelegatePurchases','/api/jumiaDelegateSuppliers','/api/jumiaDelegateProducts','/api/jumiaDelegateCatalogSeen','/api/jumiaDeliveryRequests'].includes(url.pathname))||(req.method==='GET'&&/^\/api\/product-images\/\d+$/.test(url.pathname)&&(!!db.prepare("SELECT 1 FROM records WHERE kind='products' AND json_extract(data,'$.imageId')=? AND COALESCE(json_type(data,'$.active'),'missing')<>'false' LIMIT 1").get(Number(url.pathname.split('/')[3]))||db.prepare('SELECT user_id FROM personal_image_owners WHERE image_id=?').get(Number(url.pathname.split('/')[3]))?.user_id===currentUser.id));
 if(!permitted){res.writeHead(403);return res.end(JSON.stringify({error:'Accès limité aux boutiques Jumia affectées.'}));}
 if(req.method==='GET'&&url.pathname==='/api/state'){const scoped=workspaceState({user:currentUser,list,kinds,supplierChecks:supplierStock.read(),personalSupplierChecks:delegateSupplierStock.read()}),fees=readJumiaPricingFees(db);scoped.settings={...scoped.settings,jumiaTransportFee:fees.transport,jumiaPackagingFee:fees.packaging,jumiaMinimumProfit:fees.minimumProfit,jumiaProfitPercent:fees.costProfitPercent};return res.end(JSON.stringify(scoped));}
 }
 if(req.method==='GET'&&/^\/api\/delivery-documents\/\d+$/.test(url.pathname)){const doc=deliveryDocument(db,Number(url.pathname.split('/')[3]),currentUser,list);if(!doc){res.writeHead(404);return res.end('{}');}res.setHeader('Content-Type',doc.mime);res.setHeader('Content-Disposition',"inline; filename*=UTF-8''"+encodeURIComponent(doc.name));res.setHeader('X-Content-Type-Options','nosniff');return res.end(Buffer.from(doc.content));}
 if(url.pathname==='/api/jumiaConnectionStatus'&&req.method==='GET')return res.end(JSON.stringify({...jumiaConnection.status(currentUser),reading:jumiaApiCatalog.running(currentUser)||jumiaApiCatalog.resumable(currentUser)}));
 if(url.pathname==='/api/jumiaConnection'&&req.method==='GET')return res.end(JSON.stringify(await jumiaApiCatalog.overview(currentUser)));
 if(url.pathname==='/api/jumiaOrderEmailPreferences'&&req.method==='GET')return res.end(JSON.stringify({...jumiaOrderEmails.preferences(currentUser),ruptureStatus:jumiaRuptureEmails.status(currentUser)}));
 if(url.pathname==='/api/supplierEmailPreferences'&&req.method==='GET')return res.end(JSON.stringify(supplierEmails.preferences(currentUser)));
 if(url.pathname==='/api/jumiaDelegateAvailability'){if(req.method!=='GET'||!isJumiaDelegate(currentUser)){res.writeHead(403);return res.end(JSON.stringify({error:'Compte délégué requis'}));}return res.end(JSON.stringify(delegateAvailability(currentUser,list)));}
 if(url.pathname==='/api/jumiaDelegateCatalogNotifications'){if(req.method!=='GET'||!isJumiaDelegate(currentUser)){res.writeHead(403);return res.end(JSON.stringify({error:'Compte délégué requis'}));}return res.end(JSON.stringify(catalogNotifications(currentUser,list)));}
 if(req.method==='GET'&&/^\/api\/telegram-images\/public\/\d+\/\d+$/.test(url.pathname)){const parts=url.pathname.split('/'),im=await telegramImport.image(currentUser,Number(parts[4]),Number(parts[5]));res.setHeader('Content-Type',im.mime);res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');return res.end(im.bytes);}
 if(req.method==='GET'&&/^\/api\/product-images\/\d+$/.test(url.pathname)){const imageOwner=db.prepare('SELECT user_id FROM personal_image_owners WHERE image_id=?').get(Number(url.pathname.split('/')[3]));if(imageOwner&&currentUser.role!=='admin'&&imageOwner.user_id!==currentUser.id){res.writeHead(403);return res.end(JSON.stringify({error:'Image personnelle non autorisée'}));}const im=db.prepare('SELECT * FROM product_images WHERE id=?').get(Number(url.pathname.split('/')[3]));if(!im){res.writeHead(404);return res.end();}res.setHeader('Content-Type',im.mime);return res.end(Buffer.from(im.content));}
 if(req.method==='GET' && /^\/api\/attachments\/\d+$/.test(url.pathname)){
 const attachment=db.prepare('SELECT * FROM payment_attachments WHERE id=?').get(Number(url.pathname.split('/')[3]));
 if(!attachment){res.writeHead(404);return res.end('{}');}
 res.setHeader('Content-Type',attachment.mime);
 res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(attachment.name));
 return res.end(Buffer.from(attachment.content));
 }
 if(req.method==='GET'&&/^\/api\/invoice-pdf\/\d+$/.test(url.pathname)){
 const invoice=list('documents').find(d=>d.id===Number(url.pathname.split('/')[3]));if(!invoice){res.writeHead(404);return res.end(JSON.stringify({error:'Document introuvable'}));}
 const settings=JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get()?.data||'{}'),client=list('clients').find(c=>c.id===invoice.clientId)||{},buffer=await invoicePdf(invoice,settings,client);
 res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="document-'+invoice.id+'.pdf"');res.setHeader('Cache-Control','no-store');return res.end(buffer);
 }
 if(req.method==='GET'&&url.pathname==='/api/client-statement-excel'){
 const principal=principalJumiaState(list,db.prepare('SELECT access_profile,jumia_store_ids FROM users').all()),snapshot=Object.fromEntries(['clients','documents','settlements','products'].map(k=>[k,principal.read(k)]));snapshot.personalLoanEvents=currentUser.role==='admin'?personalLoans.read(currentUser).events:[];
 const settings=JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get()?.data||'{}'),clientId=Number(url.searchParams.get('clientId')),bytes=require('./client-statement-excel').clientStatementWorkbook({user:currentUser,state:snapshot,clientId,company:settings.name||'GestStock'});
 res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition','attachment; filename="releve-client-'+clientId+'.xlsx"');res.setHeader('Cache-Control','no-store');return res.end(bytes);
 }
 if(req.method==='GET'&&url.pathname==='/api/personal-loans')return res.end(JSON.stringify(personalLoans.read(currentUser)));
 if(req.method==='GET'&&url.pathname==='/api/personal-finance')return res.end(JSON.stringify(personalFinance.read(currentUser)));
 if(req.method==='GET'&&url.pathname==='/api/bank-statements'){return res.end(JSON.stringify({rows:bankImport.summaries(currentUser),treasuryCredits:bankImport.treasuryCredits(currentUser),treasuryDebits:bankImport.treasuryDebits(currentUser)}));}
 if(req.method==='GET'&&/^\/api\/bank-statements\/\d+(?:\/pdf)?$/.test(url.pathname)){const id=Number(url.pathname.split('/')[3]);if(url.pathname.endsWith('/pdf')){const bytes=bankImport.pdf(currentUser,id);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="releve-'+id+'.pdf"');return res.end(Buffer.from(bytes));}return res.end(JSON.stringify(bankImport.detail(currentUser,id)));}
 if(req.method==='GET' && url.pathname==='/api/state'){syncRecurring(db);const principal=principalJumiaState(list,db.prepare('SELECT access_profile,jumia_store_ids FROM users').all());return res.end(JSON.stringify(Object.fromEntries([...kinds.map(k=>[k,currentUser.role!=='admin'&&['delegateProducts','delegateSuppliers','delegatePurchases','jumiaDeliveryRequests','delegateDeliveryTariffs','delegateDeliveryBills'].includes(k)?[]:k==='jumiaStores'?restockActivation.annotateStores(currentUser,principal.read(k)):principal.read(k)]),['recurringCharges',db.prepare('SELECT * FROM recurring_charges ORDER BY id').all().map(x=>({id:x.id,label:x.label,category:x.category,amount:x.amount_cents/100,active:!!x.active,startMonth:x.start_month,lastMonth:x.last_month,supplierId:x.supplier_id||null,supplierName: list('suppliers').find(s=>s.id===x.supplier_id)?.name||''}))],['expenseLifecycleHistory',currentUser.role==='admin'?db.prepare('SELECT id,expense_id AS expenseId,action,reason,actor,at,snapshot FROM expense_lifecycle_history ORDER BY id DESC').all().map(x=>({...x,snapshot:JSON.parse(x.snapshot)})):[]],['recordAudit',currentUser.role==='admin'?db.prepare('SELECT id,kind,record_id AS recordId,action,actor,at,reason,before_data,after_data FROM record_audit ORDER BY id DESC').all().map(x=>({...x,before:JSON.parse(x.before_data),after:JSON.parse(x.after_data),before_data:undefined,after_data:undefined})):[]],['delegateManagementOrders',currentUser.role==='admin'?principal.managementOrders:[]],['delegateManagementStores',currentUser.role==='admin'?principal.managementStores:[]],['currentUser',publicUser(currentUser)],['users',currentUser.role==='admin'?db.prepare('SELECT id,username,name,email,email_verified,phone,whatsapp,approval_status,requested_at,role,active,access_profile,jumia_store_ids FROM users ORDER BY id').all().map(publicUser):[]],['passwordResetEmailReady',currentUser.role==='admin'&&resetMailer.ready],['supplierStock',supplierStock.read()],['jumiaArticleCreations',currentUser.role==='admin'?beautyMarketImport.creationHistory(currentUser):[]],['personalLoanEvents',currentUser.role==='admin'?personalLoans.read(currentUser).events:[]],['bankStatementDebits',currentUser.role==='admin'?bankImport.treasuryDebits(currentUser):[]],['bankStatementCredits',currentUser.role==='admin'?bankImport.treasuryCredits(currentUser):[]],['personalTreasuryFlows',currentUser.role==='admin'?personalFinance.treasuryFlows(currentUser):{withdrawals:[],personalCashExpenses:[]}],['settings',JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get()?.data || '{}')]])));}
 if(req.method==='GET'&&url.pathname==='/api/jumiaBrands'){const q=(url.searchParams.get('q')||'').trim(),requested=Number(url.searchParams.get('offset')||0),offset=Number.isSafeInteger(requested)&&requested>=0?requested:0;const total=db.prepare('SELECT COUNT(*) AS n FROM jumia_brands').get().n;let rows=[],matched=0;if(!q){matched=total;rows=db.prepare('SELECT * FROM jumia_brands ORDER BY name,id LIMIT 50 OFFSET ?').all(offset);}else if(q.length>=3){const pattern='%'+q.replace(/[\\%_]/g,'')+'%';matched=db.prepare('SELECT COUNT(*) AS n FROM jumia_brands WHERE name LIKE ? OR code=?').get(pattern,q).n;rows=db.prepare('SELECT * FROM jumia_brands WHERE name LIKE ? OR code=? ORDER BY name,id LIMIT 50 OFFSET ?').all(pattern,q,offset);}if(isJumiaDelegate(currentUser)){const own=new Set(list('delegateBrandOwnership').filter(r=>r.ownerId===currentUser.id).map(r=>r.brandId));rows=rows.map(r=>({...r,delegateEditable:own.has(r.id)}));}return res.end(JSON.stringify({rows,total,matched,offset}));}
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>(url.pathname==='/api/cpoLinkImport'||url.pathname==='/api/jumiaExcelReconcile'||url.pathname==='/api/beautymarketImport'||url.pathname==='/api/jumiaCategories'||url.pathname==='/api/jumiaCampaign'?12500000:['/api/jumiaBrands','/api/jumiaCatalogImports','/api/jumiaDelegateWorkspace','/api/jumiaDeliveryRequests'].includes(url.pathname)?17000000:['/api/expensePayments','/api/bank-statements'].includes(url.pathname)?7500000:['/api/jumiaBatch','/api/products','/api/articleAI','/api/jumiaCategories','/api/jumiaDelegateProducts'].includes(url.pathname)?4500000:['/api/jumiaReports','/api/jumiaOrderImports','/api/jumiaDelegateImports','/api/jumiaDelegateStockExport','/api/jumiaFuelAnalysis'].includes(url.pathname)?4500000:1000000))throw Error('Requête trop volumineuse');}const body=JSON.parse(raw||'{}');let productImage=null,removeProductImage=false;
 if(url.pathname==='/api/jumiaRestockActivation'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(await restockActivation.handle(currentUser,body)));}
 if(url.pathname==='/api/jumiaAutoRupture'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(await automaticRupture.handle(currentUser,body)));}
 if(url.pathname==='/api/supplierBrandCatalog'){if(req.method!=='POST'||!['brands','products','import'].includes(body.action))throw Error('Action invalide');return res.end(JSON.stringify(body.action==='brands'?await supplierBrandCatalog.brands(currentUser,body.source):body.action==='products'?await supplierBrandCatalog.products(currentUser,body):await supplierBrandCatalog.importProduct(currentUser,body)));}
 if(url.pathname==='/api/beautymarketBrands'){if(req.method!=='POST'||!['brands','products','import','sync'].includes(body.action))throw Error('Action invalide');return res.end(JSON.stringify(body.action==='sync'?beautyMarketBrands.sync(currentUser):body.action==='brands'?beautyMarketBrands.brands(currentUser):body.action==='products'?beautyMarketBrands.products(currentUser,body):await beautyMarketBrands.importProduct(currentUser,body)));}
 if(url.pathname==='/api/beautymarketBestsellers'){if(req.method!=='POST')throw Error('Méthode invalide');if(!['list','import'].includes(body.action))throw Error('Action invalide');return res.end(JSON.stringify(body.action==='list'?await beautyMarketBestsellers.catalogue(currentUser):await beautyMarketBestsellers.importProduct(currentUser,body)));}
 if(url.pathname==='/api/jumiaTrends'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(await jumiaMarket.handle(currentUser,body)));}
 if(url.pathname==='/api/jumiaRestrictions'){if(req.method!=='POST')throw Error('Méthode invalide.');return res.end(JSON.stringify(jumiaRestrictions.handle(currentUser,body)));}
 if(url.pathname==='/api/articleAI'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(await articleAI.handle(currentUser,body)));}
 if(url.pathname==='/api/telegramConnection'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(await telegramConnection.handle(currentUser,body)));}
 if(url.pathname==='/api/telegramPrivateImport'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(await telegramPrivateImport.handle(currentUser,body)));}
 if(url.pathname==='/api/telegramImport'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(await telegramImport.handle(currentUser,body)));}
 if(url.pathname==='/api/personal-loans'&&req.method==='POST')return res.end(JSON.stringify(personalLoans.handle(currentUser,body)));
 if(url.pathname==='/api/personal-finance'&&req.method==='POST')return res.end(JSON.stringify(personalFinance.handle(currentUser,body)));
 if(url.pathname==='/api/bank-statements'&&req.method==='POST')return res.end(JSON.stringify(await bankImport.handle(currentUser,body)));
 if(url.pathname==='/api/user-approval'&&req.method==='POST'){if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Accès réservé aux administrateurs'}));}const result=reviewAccount({db,body,actor:currentUser});revokeUser(body.id);return res.end(JSON.stringify(result));}
 if(url.pathname==='/api/users' && req.method==='POST') {
 if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Accès réservé aux administrateurs.'}));}
 const existing=body.id?db.prepare('SELECT * FROM users WHERE id=?').get(Number(body.id)):null;
 if(body.id && !existing)throw Error('Compte introuvable');
 if(existing&&existing.approval_status!=='approved'&&body.active)throw Error('Acceptez d’abord cette inscription depuis la liste des utilisateurs');const email=normalizeEmail(body.email??existing?.email),phone=normalizePhone(body.phone??existing?.phone,'Téléphone'),whatsapp=normalizePhone(body.whatsapp??existing?.whatsapp,'WhatsApp');
 const userName=typeof body.username==='string'?body.username.trim():'';
 const name=typeof body.name==='string'?body.name.trim():'';
 if(!/^[a-zA-Z0-9_.@-]{3,80}$/.test(userName)||!name||name.length>100||!['admin','user','jumia_delegate'].includes(body.role)||typeof body.active!=='boolean')throw Error('Informations utilisateur invalides');
 if(!existing || body.password){if(typeof body.password!=='string'||body.password.length<16||body.password.length>256)throw Error('Mot de passe : entre 16 et 256 caractères');}
 const delegate=body.role==='jumia_delegate',storeIds=delegate?(body.storeIds??[]):[];if(delegate&&(!Array.isArray(storeIds)||new Set(storeIds).size!==storeIds.length||storeIds.some(id=>!Number.isSafeInteger(id)||!list('jumiaStores').some(s=>s.id===id&&s.active!==false))))throw Error('Sélection de boutiques invalide');
 const storedRole=delegate?'user':body.role,profile=delegate?'jumia_delegate':'full';
 const hash=body.password?await hashPassword(body.password):existing.password_hash;
 db.exec('BEGIN IMMEDIATE');try {
 const latest=existing?db.prepare('SELECT * FROM users WHERE id=?').get(existing.id):null;
 if(latest?.role==='admin' && latest.active && (body.role!=='admin'||!body.active) && db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND active=1").get().n<=1)throw Error('Conservez au moins un administrateur actif');
 if(existing)db.prepare('UPDATE users SET username=?,name=?,password_hash=?,role=?,active=?,access_profile=?,jumia_store_ids=?,email=?,phone=?,whatsapp=? WHERE id=?').run(userName,name,hash,storedRole,Number(body.active),profile,JSON.stringify(storeIds),email,phone,whatsapp,existing.id);
 else db.prepare('INSERT INTO users(username,name,password_hash,role,active,access_profile,jumia_store_ids,catalog_seen_id,email,phone,whatsapp) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(userName,name,hash,storedRole,Number(body.active),profile,JSON.stringify(storeIds),list('products').reduce((n,p)=>Math.max(n,p.id),0),email,phone,whatsapp);
 db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');if(error.message.includes('UNIQUE'))throw Error('Ce nom de connexion ou cet email existe déjà');throw error;}
 if(existing)revokeUser(existing.id);
 return res.end('{}');
 }
 if(url.pathname==='/api/recurringCharges' && req.method==='POST'){
 syncRecurring(db);
 if(typeof body.label!=='string'||!body.label.trim()||typeof body.category!=='string'||!body.category.trim()||typeof body.active!=='boolean'||!Number.isFinite(body.amount)||body.amount<=0||!Number.isSafeInteger(Math.round(body.amount*100))||Math.abs(body.amount*100-Math.round(body.amount*100))>0.00001)throw Error('Charge périodique invalide');
 if(typeof body.startMonth!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.startMonth)||body.startMonth<'2020-01'||body.startMonth>'2100-12')throw Error('Mois de début invalide');
 const existing=body.id?db.prepare('SELECT * FROM recurring_charges WHERE id=?').get(body.id):null;
 if(body.id&&!existing)throw Error('Charge périodique introuvable');
 if(!existing&&body.startMonth<new Date().toISOString().slice(0,7))throw Error('Choisissez le mois actuel ou un mois futur');
 const supplier=body.supplierId?list('suppliers').find(x=>x.id===body.supplierId):null;
 if(body.supplierId&&!supplier)throw Error('Fournisseur introuvable');
 if(existing)db.prepare('UPDATE recurring_charges SET label=?,category=?,amount_cents=?,active=?,start_month=?,supplier_id=? WHERE id=?').run(body.label.trim(),body.category.trim(),Math.round(body.amount*100),Number(body.active),body.startMonth,supplier?.id||null,body.id);
 else db.prepare('INSERT INTO recurring_charges(label,category,amount_cents,active,start_month,supplier_id) VALUES(?,?,?,?,?,?)').run(body.label.trim(),body.category.trim(),Math.round(body.amount*100),Number(body.active),body.startMonth,supplier?.id||null);
 syncRecurring(db);return res.end('{}');
 }
 if(url.pathname==='/api/jumiaDelegateCatalogSeen'){if(req.method!=='POST'||!isJumiaDelegate(currentUser)){res.writeHead(403);return res.end(JSON.stringify({error:'Compte délégué requis'}));}return res.end(JSON.stringify(markCatalogSeen({db,user:currentUser,body,list})));}
 if(url.pathname==='/api/jumiaDelegateProducts'){if(req.method!=='POST'||!isJumiaDelegate(currentUser)){res.writeHead(403);return res.end(JSON.stringify({error:'Compte délégué requis'}));}return res.end(JSON.stringify(handleDelegateProduct({db,body,user:currentUser,list,save})));}
 if(['/api/delegateProducts','/api/delegateSuppliers'].includes(url.pathname)){res.writeHead(403);return res.end(JSON.stringify({error:'Utilisez les modules personnels du délégué'}));}
 if(url.pathname==='/api/delegatePurchases'){if(req.method!=='POST'||currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Accès administrateur requis'}));}return res.end(JSON.stringify(handleDelegatePurchase({db,body,user:currentUser,list,save})));}
 if(url.pathname==='/api/jumiaDelegatePurchases'||url.pathname==='/api/jumiaDelegateSuppliers'){if(req.method!=='POST'||!isJumiaDelegate(currentUser)){res.writeHead(403);return res.end(JSON.stringify({error:'Compte délégué requis'}));}return res.end(JSON.stringify(url.pathname.endsWith('Suppliers')?handleDelegateSupplier({db,body,user:currentUser,list,save}):handleDelegatePurchase({db,body,user:currentUser,list,save,assignedStoreIds:assignedStores(currentUser)})));}
 if(url.pathname==='/api/jumiaDeliveryTariffs'||url.pathname==='/api/jumiaDeliveryBilling'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(url.pathname.endsWith('Tariffs')?saveTariffs({db,body,user:currentUser,list,save}):handleBilling({db,body,user:currentUser,list,save})));}
 if(url.pathname==='/api/jumiaDeliveryRequests'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleDeliveryRequest({db,body,user:currentUser,list,save})));}
 if(url.pathname==='/api/jumiaDelegateWorkspace'){if(req.method!=='POST'||!isJumiaDelegate(currentUser))throw Error('Compte délégué requis');return res.end(JSON.stringify(handleWorkspace({db,body,user:currentUser,list,save,kinds})));}
 if(['/api/jumiaDelegateOrders','/api/jumiaDelegateListings','/api/jumiaDelegateStores','/api/jumiaDelegateImports','/api/jumiaDelegateStockExport'].includes(url.pathname)){if(req.method!=='POST'||!isJumiaDelegate(currentUser)){res.writeHead(403);return res.end(JSON.stringify({error:'Compte délégué requis'}));}return res.end(JSON.stringify(delegateMutation({db,body,user:currentUser,list,save,kind:url.pathname.split('/')[2]})));}
 if(url.pathname==='/api/jumiaOrderCheck'){if(req.method!=='POST'||!['auto','check','read','synchronize','importNew','dailyStatus','dailyNow','reviews','confirmReturn'].includes(body.action))throw Error('Action de vérification invalide');if(body.action==='auto'){const links=jumiaApiCatalog.links(currentUser);jumiaOrderCheck.daily([currentUser],undefined,{auto:true}).catch(()=>{});return res.end(JSON.stringify({stores:links.map(l=>({storeId:l.storeId}))}));}if(body.action==='synchronize')return res.end(JSON.stringify(await jumiaOrderCheck.synchronize(currentUser,body.checkId,{batchSize:body.batchSize})));if(body.action==='importNew')return res.end(JSON.stringify(await jumiaOrderCheck.importNew(currentUser,body.checkId)));if(body.action==='reviews')return res.end(JSON.stringify(jumiaOrderSync.reviews(currentUser,body.storeId)));if(body.action==='confirmReturn')return res.end(JSON.stringify(jumiaOrderSync.confirmReturn(currentUser,body)));if(body.action==='dailyStatus')return res.end(JSON.stringify({...jumiaOrderCheck.dailyStatus(currentUser,body.storeId),reviews:jumiaOrderSync.reviews(currentUser,body.storeId)}));if(body.action==='dailyNow'){jumiaApiCatalog.binding(currentUser,body.storeId);if(jumiaConnection.busy(currentUser))throw Error('Une lecture Jumia est en cours. Attendez sa fin ou annulez-la avant de vérifier les commandes');jumiaOrderCheck.daily([currentUser],body.storeId).catch(()=>{});return res.end(JSON.stringify({...jumiaOrderCheck.dailyStatus(currentUser,body.storeId),reviews:jumiaOrderSync.reviews(currentUser,body.storeId)}));}return res.end(JSON.stringify(body.action==='check'?await jumiaOrderCheck.check(currentUser,body):body.checkId?jumiaOrderCheck.read(currentUser,body.checkId):jumiaOrderCheck.latest(currentUser,body.storeId)));}
 if(url.pathname==='/api/jumiaCatalogConnection'){if(req.method!=='POST'||!['importAll','bind','createAndBind','start','status','cancel','partial','correctLink','commit'].includes(body.action))throw Error('Action catalogue invalide');return res.end(JSON.stringify(await jumiaApiCatalog[body.action](currentUser,body)));}
 if(url.pathname==='/api/jumiaConnection'){if(req.method!=='POST')throw Error('Méthode invalide');if(!['connect','add','disconnect'].includes(body.action))throw Error('Action invalide');return res.end(JSON.stringify(body.action==='disconnect'?jumiaConnection.disconnect(currentUser,body.connectionId??0):await jumiaConnection.connect(currentUser,body)));}
 if(url.pathname==='/api/jumiaCampaign'){if(req.method!=='POST'||!['preview','export'].includes(body.action))throw Error('Action campagne invalide.');if(body.action==='preview')return res.end(JSON.stringify(jumiaCampaign.preview(currentUser,body)));const bytes=jumiaCampaign.exportFile(currentUser,body);res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition','attachment; filename=jumia-campaign-ready.xlsx');return res.end(bytes);}
 if(url.pathname==='/api/cpoLinkImport'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(require('./cpo-link-import').importCpoLinks({db,rawList,save,user:currentUser,body})));}
 if(url.pathname==='/api/jumiaExcelReconcile'){if(req.method!=='POST'||!['preview','status','cancel','commit'].includes(body.action))throw Error('Action rapprochement Excel invalide');return res.end(JSON.stringify(await jumiaExcelReconcile[body.action](currentUser,body)));}
 if(url.pathname==='/api/jumiaListingState'){if(req.method!=='POST'||!['refresh','status','toggle','verify','rejected'].includes(body.action))throw Error('Action état Jumia invalide.');return res.end(JSON.stringify(await jumiaListingState[body.action](currentUser,body)));}
 if(url.pathname==='/api/jumiaListingContent'){if(req.method!=='POST'||!['inspect','prepare','send','verify'].includes(body.action))throw Error('Action correction Jumia invalide');return res.end(JSON.stringify(await jumiaListingContent[body.action](currentUser,body)));}
 if(url.pathname==='/api/jumiaListingPrice'){if(req.method!=='POST'||!['inspect','prepare','send','verify'].includes(body.action))throw Error('Action prix invalide.');return res.end(JSON.stringify(await jumiaListingPrice[body.action](currentUser,body)));}
 if(url.pathname==='/api/jumiaBatch'){if(req.method!=='POST'||!['prepare','status','draft','saveReview','send','history'].includes(body.action))throw Error('Action du lot invalide.');const result=body.action==='status'?jumiaBatch.status(currentUser,body.batchId):body.action==='history'?jumiaBatch.history(currentUser):await jumiaBatch[body.action](currentUser,body);return res.end(JSON.stringify(result));}
 if(url.pathname==='/api/beautymarketImport'){if(req.method!=='POST'||!['useGeneratedImages','preview','status','attributes','mapCategory','reloadCategories','exportExcel','review','correctRejected','commit','verify','latest'].includes(body.action))throw Error('Action invalide');if(body.action==='exportExcel'){const file=await beautyMarketImport.exportExcel(currentUser,body);res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition','attachment; filename=jumia-product-creation.xlsx');return res.end(file);}const result=body.action==='status'?beautyMarketImport.status(currentUser,body.importId):body.action==='verify'?await beautyMarketImport.verify(currentUser,body.importId):body.action==='latest'?beautyMarketImport.latest(currentUser,body.storeId,body.productId):await beautyMarketImport[body.action](currentUser,body);return res.end(JSON.stringify(result));}
 if(url.pathname==='/api/jumiaPriceControl'){if(req.method!=='POST'||!['start','status'].includes(body.action))throw Error('Action invalide');return res.end(JSON.stringify(body.action==='start'?jumiaPriceControl.start(currentUser):jumiaPriceControl.status(currentUser)));}
 if(url.pathname==='/api/jumiaRuptureActions'){if(req.method!=='POST'||!['start','status','latest','apply','verify'].includes(body.action))throw Error('Action invalide');const result=body.action==='start'?jumiaRuptureActions.start(currentUser):body.action==='status'?jumiaRuptureActions.status(currentUser,body.previewId):body.action==='latest'?jumiaRuptureActions.latest(currentUser):await jumiaRuptureActions[body.action](currentUser,body);return res.end(JSON.stringify(result));}
 if(url.pathname==='/api/jumiaProductStatusTest'){if(req.method!=='POST'||!['start','verify','zero'].includes(body.action)||!Number.isSafeInteger(body.storeId))throw Error('Action invalide');return res.end(JSON.stringify(await jumiaProductStatusTest[body.action](currentUser,body.storeId)));}
 if(url.pathname==='/api/jumiaProductCheck'){if(req.method!=='POST'||!['start','status'].includes(body.action))throw Error('Action invalide');if(body.action==='status')return res.end(JSON.stringify(jumiaRuptureEmails.manualStatus(currentUser)));const products=isJumiaDelegate(currentUser)?workspaceState({user:currentUser,list,kinds,supplierChecks:supplierStock.read()}).products:principalJumiaState(list,db.prepare('SELECT access_profile,jumia_store_ids FROM users').all()).read('products');return res.end(JSON.stringify(jumiaRuptureEmails.startManual(currentUser,products)));}
 if(url.pathname==='/api/jumiaOrderEmailPreferences'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(jumiaOrderEmails.configure(currentUser,body)));}
 if(url.pathname==='/api/supplierEmailPreferences'){if(req.method!=='POST')throw Error('Méthode invalide');const pref=supplierEmails.configure(currentUser,body,supplierStock.read());supplierEmails.flush().catch(()=>{});return res.end(JSON.stringify(pref));}
 if(url.pathname==='/api/delegateSupplierStock'){if(req.method!=='POST'||!isJumiaDelegate(currentUser)||!Number.isSafeInteger(body.productId)||!list('delegateProducts').some(p=>p.id===body.productId&&p.ownerId===currentUser.id&&p.active!==false)){res.writeHead(403);return res.end(JSON.stringify({error:'Produit personnel non autorisé'}));}return res.end(JSON.stringify(await delegateSupplierStock.check(body.productId,body.source||'beautymarket')));}
 if(url.pathname==='/api/supplierStock'){if(req.method!=='POST'||!Number.isSafeInteger(body.productId))throw Error('Article invalide');if(isJumiaDelegate(currentUser)&&!list('jumiaStores').filter(s=>assignedStores(currentUser).includes(s.id)).some(s=>(s.listings||[]).some(l=>l.productId===body.productId))){res.writeHead(403);return res.end(JSON.stringify({error:'Article non lié à vos boutiques'}));}const result=await supplierStock.check(body.productId,body.source||'beautymarket');supplierEmails.flush().catch(()=>{});return res.end(JSON.stringify(result));}
 const kind=url.pathname.split('/')[2];if(['delegateProducts','delegateSuppliers'].includes(kind)){res.writeHead(403);return res.end(JSON.stringify({error:'Utilisez les modules personnels du délégué'}));}if(kind==='settings'){if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Accès réservé aux administrateurs.'}));}const current=JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get()?.data||'{}'),next={...current,...body,...normalizePricingFeeSettings(body),...normalizeFinanceCategorySettings(body)};db.prepare('INSERT INTO settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(JSON.stringify(next));return res.end('{}');}
 if(kind==='jumiaFuelAnalysis'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(analyzeFuelOrders(body,list)));}
 if(kind==='fuelExpenses'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleFuel({db,body,user:currentUser,list,save})));}
 if(kind==='jumiaOrderImports'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleOrderImport({db,body,user:currentUser,list,save})));}
 if(kind==='jumiaBrands'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleBrands(db,body,currentUser)));}
 if(kind==='jumiaPayouts'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleJumiaPayout({db,body,user:currentUser,list,save})));}
 if(kind==='jumiaCatalogImports'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleCatalog({db,body,user:currentUser,list,save})));}
 if(!kinds.includes(kind)&&kind!=='adminRecords')throw Error('Module inconnu');
 if(kind==='jumiaReports'&&['previewUpdate','commitUpdate'].includes(body.action))return res.end(JSON.stringify(handleReportUpdate({db,body,user:currentUser,list,save})));
 if(['jumiaStores','jumiaOrders','jumiaHubs','jumiaReports','jumiaCategories'].includes(kind)){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleJumia({db,body,user:currentUser,list,save,kind})));}
 if(kind==='accountOpenings'){
 if(req.method!=='POST'||currentUser.role!=='admin')throw Error('Gestion de trésorerie réservée aux administrateurs');
 if(!Number.isSafeInteger(body.bankId)||body.bankId<0||(body.bankId&&!list('banks').some(b=>b.id===body.bankId)))throw Error('Compte invalide');
 if(!Number.isFinite(body.amount)||!Number.isSafeInteger(Math.round(body.amount*100))||Math.abs(body.amount*100-Math.round(body.amount*100))>0.00001||typeof body.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.date)||Number.isNaN(Date.parse(body.date))||new Date(body.date).toISOString().slice(0,10)!==body.date||body.date>new Date().toISOString().slice(0,10)||!body.reason?.trim())throw Error('Solde, date et motif obligatoires');
 const old=list(kind).find(o=>o.bankId===body.bankId);if(old&&JSON.stringify(old)!==body.expectedRecord)throw Error('Le solde initial a changé. Rechargez');
 const updated={bankId:body.bankId,amountCents:Math.round(body.amount*100),date:body.date,reason:body.reason.trim(),updatedBy:currentUser.name,updatedAt:new Date().toISOString()};
 db.exec('BEGIN IMMEDIATE');try{const id=save(kind,updated,old?.id);if(old)auditRecord(db,kind,old,{...updated,id},currentUser,'Modification','Solde initial : '+body.reason.trim());db.exec('COMMIT');return res.end(JSON.stringify({id}));}catch(e){db.exec('ROLLBACK');throw e;}
 }
 if(kind==='settlements'){if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleSettlement({db,list,save,user:currentUser,body})));}
 if(kind==='adminRecords'){
 if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Accès administrateur requis'}));}
 if(req.method!=='POST')throw Error('Méthode invalide');return res.end(JSON.stringify(handleRecordAdmin({db,body,user:currentUser,list,save})));
 }
 if(kind==='expenses' && body.action==='setActive'){
 if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Désactivation réservée aux administrateurs.'}));}
 if(!Number.isSafeInteger(body.id)||typeof body.active!=='boolean'||typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>1000)throw Error('Charge, état et motif obligatoires');
 db.exec('BEGIN IMMEDIATE');try{
 const expense=list('expenses').find(x=>x.id===body.id);if(!expense)throw Error('Charge introuvable');
 if(body.expectedActive!==(expense.active!==false))throw Error('L’état de la charge a changé. Rechargez la page.');
 if(body.active===(expense.active!==false))throw Error('La charge possède déjà cet état');
 const at=new Date().toISOString();
 const updated={...expense,active:body.active,stateChangedAt:at,stateChangedBy:currentUser.name};save('expenses',updated,expense.id);auditRecord(db,'expenses',expense,updated,currentUser,body.active?'Réactivation':'Désactivation',body.reason.trim());
 db.prepare('INSERT INTO expense_lifecycle_history(expense_id,action,reason,actor,at,snapshot) VALUES(?,?,?,?,?,?)').run(expense.id,body.active?'Réactivation':'Désactivation',body.reason.trim(),currentUser.name,at,JSON.stringify(expense));
 db.exec('COMMIT');return res.end('{}');
 }catch(error){db.exec('ROLLBACK');throw error;}
 }
 if(kind==='banks'){
 if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Accès réservé aux administrateurs.'}));}
 if(req.method!=='POST')throw Error('Désactivez la banque pour conserver son historique');
 if(typeof body.name!=='string'||!body.name.trim()||typeof body.active!=='boolean')throw Error('Nom et état de la banque obligatoires');
 if(body.id!==undefined&&(!Number.isSafeInteger(body.id)||!list('banks').some(b=>b.id===body.id)))throw Error('Banque introuvable');
 for(const key of ['account','rib','agency'])if(body[key]!==undefined&&typeof body[key]!=='string')throw Error('Informations bancaires invalides');
 const old=list('banks').find(x=>x.id===body.id);const updated={name:body.name.trim(),account:body.account||'',rib:body.rib||'',agency:body.agency||'',active:body.active};const id=save('banks',updated,body.id);if(old)auditRecord(db,'banks',old,{...updated,id},currentUser,old.active!==body.active?(body.active?'Réactivation':'Désactivation'):'Modification','Gestion bancaire');return res.end(JSON.stringify({id}));
 }
 if(kind==='expensePayments' && body.id!==undefined){
 if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Modification et validation réservées aux administrateurs.'}));}
 const existing=Number.isSafeInteger(body.id)?list(kind).find(x=>x.id===body.id):null;
 if(!existing)throw Error('Paiement introuvable');
 if(body.expectedUpdatedAt!==(existing.updatedAt||existing.createdAt))throw Error('Le paiement a changé. Rechargez la page.');
 if(existing.active===false&&body.action!=='attachment')throw Error('Réactivez le paiement avant sa modification');
 if(body.action!=='attachment'&&list('expenses').find(x=>x.id===existing.expenseId)?.active===false)throw Error('Réactivez la charge avant de modifier ou valider son paiement');
 if(body.action==='validate'){
 if(existing.method!=='Chèque'||existing.status==='validated')throw Error('Ce chèque ne peut pas être validé');
 const value=body.clearedDate;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value||value>new Date().toISOString().slice(0,10))throw Error('Date d’encaissement invalide');
 const updated={...existing,status:'validated',clearedDate:value,validatedBy:currentUser.name,updatedAt:new Date().toISOString(),updatedBy:currentUser.name};
 updated.history=[...(existing.history||[]),{action:'Encaissement validé',by:currentUser.name,at:updated.updatedAt,previous:{...existing,history:undefined}}];
 save(kind,updated,existing.id);return res.end('{}');
 }
 if(body.action==='attachment')Object.assign(body,{...existing,attachment:body.attachment,action:'attachment',expectedUpdatedAt:body.expectedUpdatedAt});
 }
 if(['expenses','expensePayments'].includes(kind)) {
 if(req.method!=='POST')throw Error('Les charges et paiements sont conservés dans l’historique');
 const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 const cents=value=>{if(!Number.isFinite(value)||value<=0||!Number.isSafeInteger(Math.round(value*100))||Math.abs(value*100-Math.round(value*100))>0.00001)throw Error('Montant positif avec deux décimales maximum');return Math.round(value*100);};
 const amountCents=cents(body.amount);
 if(!validDate(body.date))throw Error('Date invalide');
 if(kind==='expenses') {
 if(typeof body.label!=='string'||!body.label.trim()||typeof body.category!=='string'||!body.category.trim())throw Error('Libellé et catégorie obligatoires');
 if(body.id!==undefined){if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Accès administrateur requis'}));}return res.end(JSON.stringify(handleRecordAdmin({db,body:{...body,kind:'expenses',action:'modify',data:body},user:currentUser,list,save})));}
 const supplier=body.supplierId?list('suppliers').find(x=>x.id===body.supplierId):null;
 if(body.supplierId&&!supplier)throw Error('Fournisseur introuvable');
 const id=save(kind,{label:body.label.trim(),category:body.category.trim(),amount:amountCents/100,amountCents,date:body.date,supplierId:supplier?.id||null,supplierName:supplier?.name||'',reference:String(body.reference||''),notes:String(body.notes||''),createdBy:currentUser.name,createdAt:new Date().toISOString()});
 return res.end(JSON.stringify({id}));
 }
 if(!['Espèces','Virement','App banque','Chèque','Carte','Autre'].includes(body.method))throw Error('Paiement invalide');
 const previous=body.id?list('expensePayments').find(p=>p.id===body.id):null;
 const bank=body.bankId?list('banks').find(b=>b.id===body.bankId&&(b.active||previous?.bankId===b.id)):null;
 if(body.bankId&&!bank)throw Error('Banque introuvable ou désactivée');
 if(body.method==='Chèque'&&(!bank||typeof body.chequeNumber!=='string'||!body.chequeNumber.trim()||!validDate(body.chequeDueDate)))throw Error('Pour un chèque : banque, numéro et date d’échéance obligatoires');
 let attachment=null;
 if(body.attachment){
 const file=body.attachment;
 if(typeof file.name!=='string'||!file.name.trim()||file.name.length>200||typeof file.base64!=='string'||! /^[A-Za-z0-9+/]*={0,2}$/.test(file.base64))throw Error('Pièce jointe invalide');
 const bytes=Buffer.from(file.base64,'base64');
 if(!bytes.length||bytes.length>5*1024*1024||bytes.toString('base64')!==file.base64)throw Error('Pièce jointe : maximum 5 Mo');
 const isPdf=bytes.subarray(0,5).toString()==='%PDF-';
 const isPng=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const isJpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(!((file.mime==='application/pdf'&&isPdf)||(file.mime==='image/png'&&isPng)||(file.mime==='image/jpeg'&&isJpeg)))throw Error('Formats acceptés : PDF, PNG et JPEG');
 attachment={name:file.name.replace(/[\/\\\r\n]/g,'_'),mime:file.mime,bytes};
 }
 db.exec('BEGIN IMMEDIATE');try {
 const expense=list('expenses').find(x=>x.id===body.expenseId);if(!expense)throw Error('Charge introuvable');
 if(expense.active===false&&body.action!=='attachment')throw Error('Cette charge est non active');
 const paid=list('expensePayments').filter(p=>p.expenseId===expense.id&&p.id!==body.id&&p.active!==false).reduce((sum,p)=>sum+p.amountCents,0);
 if(amountCents>expense.amountCents-paid)throw Error('Le paiement dépasse le reste à payer');
 const supplierId=body.supplierId||expense.supplierId;
 const supplier=supplierId?list('suppliers').find(x=>x.id===supplierId):null;
 if(body.supplierId&&!supplier)throw Error('Fournisseur introuvable');
 let attachmentInfo=previous?.attachment||null;
 if(attachment){const attachmentId=Number(db.prepare('INSERT INTO payment_attachments(name,mime,content) VALUES(?,?,?)').run(attachment.name,attachment.mime,attachment.bytes).lastInsertRowid);attachmentInfo={id:attachmentId,name:attachment.name};}
 const updated={active:previous?.active!==false,bankId:bank?.id||null,bankName:bank?.name||'',bankAccount:bank?.account||'',chequeNumber:body.method==='Chèque'?body.chequeNumber.trim():'',chequeDueDate:body.method==='Chèque'?body.chequeDueDate:'',supplierId:supplier?.id||expense.supplierId||null,supplierName:supplier?.name||expense.supplierName||'',attachment:attachmentInfo,expenseId:expense.id,label:expense.label,amount:amountCents/100,amountCents,date:body.date,method:body.method,reference:String(body.reference||''),notes:String(body.notes||''),createdBy:previous?.createdBy||currentUser.name,createdAt:previous?.createdAt||new Date().toISOString()};
 const financialChanged=previous&&(previous.amountCents!==amountCents||previous.method!==body.method||previous.bankId!==updated.bankId||previous.chequeNumber!==updated.chequeNumber||previous.chequeDueDate!==updated.chequeDueDate);
 updated.status=body.method==='Chèque'?(!financialChanged&&previous?.status==='validated'?'validated':'pending'):'validated';
 updated.clearedDate=updated.status==='validated'&&body.method==='Chèque'?previous?.clearedDate||'':'';
 updated.updatedAt=new Date().toISOString();updated.updatedBy=currentUser.name;
 updated.history=previous?[...(previous.history||[]),{action:body.action==='attachment'?'Justificatif joint':'Paiement modifié',at:updated.updatedAt,by:currentUser.name,previous:{...previous,history:undefined}}]:[];
 const id=save(kind,updated,body.id);
 db.exec('COMMIT');return res.end(JSON.stringify({id}));
 }catch(error){db.exec('ROLLBACK');throw error;}
 }
 if(req.method==='DELETE')throw Error('Utilisez Désactiver : aucun élément ne doit être supprimé');
 if(req.method!=='POST')throw Error('Méthode non autorisée');
 if(kind==='products'){
 if(body.quantityMode!==undefined&&!['unit','decimal'].includes(body.quantityMode))throw Error('Mode de quantité invalide');
 body.quantityMode=body.quantityMode||productQuantityMode({...list('products').find(p=>p.id===body.id),...body});
 validateProductQuantity(body,body.stock);validateProductQuantity(body,body.min);
 if(body.removeImage!==undefined&&typeof body.removeImage!=='boolean')throw Error('Choix image invalide');
 removeProductImage=body.removeImage===true;delete body.removeImage;if(removeProductImage&&body.image)throw Error('Choisissez retirer ou remplacer l’image');
 if(body.productType!==undefined&&!['PARA','ECOM','PROF'].includes(body.productType))throw Error('Type de produit invalide');
 body.productType=body.productType||productType({...list('products').find(p=>p.id===body.id),...body});
 if(body.telegramUrl!==undefined)body.telegramUrl=telegramProductUrl(body.telegramUrl);
 if(body.supplierUrl!==undefined)body.supplierUrl=supplierUrl(body.supplierUrl);
 if(body.parabudgetUrl!==undefined)body.parabudgetUrl=supplierUrl(body.parabudgetUrl,'parabudget');
 if(body.universparaUrl!==undefined)body.universparaUrl=supplierUrl(body.universparaUrl,'universpara');
 if(body.beautymallUrl!==undefined)body.beautymallUrl=supplierUrl(body.beautymallUrl,'beautymall');
 if(body.imageUrl){let url;try{url=new URL(body.imageUrl);}catch{throw Error('URL image invalide');}if(url.protocol!=='https:'||url.hostname!=='vendorcenter.jumia.com')throw Error('URL image Jumia invalide');}
 delete body.imageId;delete body.imageName;
 if(body.image)productImage=readProductImage(body.image);delete body.image;

 for(const key of ['barcode','sku'])if(body[key]!==undefined&&(typeof body[key]!=='string'||body[key].length>150))throw Error('Code-barres ou SKU vendeur invalide');
 Object.assign(body,require('./product-details').productDetails(body));
 if(body.jumiaCommissionPercent!==undefined&&(!Number.isFinite(body.jumiaCommissionPercent)||body.jumiaCommissionPercent<0||body.jumiaCommissionPercent>100))throw Error('Commission Jumia invalide');
 if(body.purchasePrice!==undefined&&(!Number.isFinite(body.purchasePrice)||body.purchasePrice<0))throw Error('Prix d’achat invalide');
 if(typeof body.name!=='string'||!body.name.trim()||![body.price,body.min].every(x=>Number.isFinite(x)&&x>=0)||!Number.isFinite(body.stock)||(body.id===undefined&&body.stock<0))throw Error('Produit invalide');
 if(body.id!==undefined){
 const existing=Number.isSafeInteger(body.id)?list('products').find(p=>p.id===body.id):null;
 if(!existing)throw Error('Produit introuvable');
 if(body.stock!==existing.stock)throw Error('Le stock est calculé automatiquement à partir des achats et ventes');
 if(body.expectedStock!==existing.stock)throw Error('Le stock a changé. Rouvrez le produit avant de modifier.');
 }
 if(body.id===undefined)body.initialStock=body.stock;else{delete body.initialStock;delete body.purchased;delete body.sold;}
 delete body.expectedStock;body.name=body.name.trim();
 }
 if(['clients','suppliers'].includes(kind)){
 if(typeof body.name!=='string'||!body.name.trim())throw Error('Nom obligatoire');
 if(body.id!==undefined&&(!Number.isSafeInteger(body.id)||!db.prepare('SELECT id FROM records WHERE id=? AND kind=?').get(body.id,kind)))throw Error('Contact introuvable');
 for(const key of ['phone','email','address','ice'])if(body[key]!==undefined&&typeof body[key]!=='string')throw Error('Informations de contact invalides');
 body.name=body.name.trim();
 }
 if(kind==='documents'){
 const operation=normalizeClientOperation(body,list);Object.assign(body,operation.fields);
 if(body.id!==undefined)throw Error('Utilisez le formulaire de modification administrateur');
 if(!['Facture','Devis','Retour'].includes(body.type)||!body.lines?.length)throw Error('Document invalide');
 db.exec('BEGIN IMMEDIATE');try{
 body.active=true;const quantities=new Map();body.lines=body.lines.map(l=>{const p=list('products').find(p=>p.id===l.productId);if(!p||p.active===false||!Number.isFinite(l.qty)||l.qty<=0)throw Error('Quantité invalide');validateProductQuantity(p,l.qty);quantities.set(p.id,(quantities.get(p.id)||0)+l.qty);const price=Object.hasOwn(l,'price')?l.price:p.price;if(!Number.isFinite(price)||price<0||!Number.isSafeInteger(Math.round(price*100))||Math.abs(price*100-Math.round(price*100))>0.00001)throw Error('Prix de vente invalide');return {productId:p.id,name:p.name,qty:l.qty,price};});
 if(!Number.isFinite(body.tax)||body.tax<0||body.tax>100)throw Error('TVA invalide');body.total=body.lines.reduce((s,l)=>s+l.qty*l.price,0)*(1+body.tax/100);if(!Number.isFinite(body.total)||!Number.isSafeInteger(Math.round(body.total*100)))throw Error('Total du document invalide');
 if(body.type==='Retour'&&!list('clients').some(c=>c.id===body.clientId&&c.active!==false))throw Error('Choisissez un client actif pour ce retour');if(body.requestId!==undefined){if(typeof body.requestId!=='string'||!/^[-a-zA-Z0-9]{16,100}$/.test(body.requestId))throw Error('Identifiant de saisie invalide');const prior=list('documents').find(d=>d.requestId===body.requestId&&d.createdById===currentUser.id);if(prior){if(clientOperationFingerprint(prior)!==clientOperationFingerprint(body)||body.date!==undefined&&String(prior.date||'').slice(0,10)!==body.date)throw Error('Cette saisie est déjà enregistrée avec un autre contenu');db.exec('COMMIT');return res.end(JSON.stringify({id:prior.id,alreadySaved:true}));}}if(['Facture','Retour'].includes(body.type))for(const [id,qty] of quantities){const p=list('products').find(p=>p.id===id);save('products',{...p,stock:p.stock+(body.type==='Retour'?qty:-qty)},id);}
 body.createdBy=currentUser.name;body.createdById=currentUser.id;body.clientName=list('clients').find(c=>c.id===body.clientId)?.name||'Client comptoir';body.createdAt=new Date().toISOString();body.date=body.date||body.createdAt;body.number=(body.type==='Retour'?'RET':body.type==='Facture'?'FAC':'DEV')+'-'+String(list('documents').length+1).padStart(5,'0');const id=save(kind,body),paymentId=createClientOperationPayment({operation,document:body,id,user:currentUser,save});if(paymentId)save(kind,{...body,paymentId},id);db.exec('COMMIT');return res.end(JSON.stringify({id,paymentId}));
 }catch(e){db.exec('ROLLBACK');throw e;}}
 if(kind==='inventories'){
 if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Inventaire réservé aux administrateurs'}));}
 if(body.id!==undefined)throw Error('Utilisez Modifier');
 const product=list('products').find(p=>p.id===body.productId&&p.active!==false);
 if(!product||!Number.isFinite(body.counted)||body.counted<0||typeof body.reason!=='string'||!body.reason.trim())throw Error('Article, quantité comptée et motif obligatoires');
 validateProductQuantity(product,body.counted);
 if(body.expectedStock!==product.stock)throw Error('Le stock a changé. Rechargez avant de valider l’inventaire');
 const id=save(kind,{productId:product.id,name:product.name,counted:body.counted,previousStock:product.stock,delta:body.counted-product.stock,reason:body.reason.trim(),date:new Date().toISOString(),createdBy:currentUser.name,active:true});return res.end(JSON.stringify({id}));
 }
 if(kind==='movements'){
 if(body.id!==undefined){
 if(body.action!=='receive')throw Error('Utilisez le formulaire de modification administrateur');
 const old=list('movements').find(m=>m.id===body.id);if(!old||old.active===false||old.status!=='pending')throw Error('Achat en instance introuvable');
 if(JSON.stringify(old)!==body.expectedRecord)throw Error('Cette opération a changé. Rechargez la page');
 const updated={...old,status:'received',receivedAt:new Date().toISOString(),receivedBy:currentUser.name};
 db.exec('BEGIN IMMEDIATE');try{save(kind,updated,old.id);auditRecord(db,kind,old,updated,currentUser,'Réception','Achat reçu');db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}return res.end('{}');
 }
 if(body.status!==undefined&&!['pending','received'].includes(body.status))throw Error('État de réception invalide');
 if(body.unitPrice!==undefined&&(!Number.isFinite(body.unitPrice)||body.unitPrice<0))throw Error('Prix achat invalide');
 const supplier=body.supplierId?list('suppliers').find(s=>s.id===body.supplierId&&s.active!==false):null;if(body.supplierId&&!supplier)throw Error('Fournisseur introuvable');
 body.status=body.status||'received';body.supplierName=supplier?.name||'';
 const purchase=purchaseDocument(body,list('products')),lines=purchase.lines;
 db.exec('BEGIN IMMEDIATE');try{assertUniquePurchaseReference(list('movements'),body);body.reference=String(body.reference||'').trim();const id=save(kind,{...body,...purchase,active:true,name:lines.map(l=>l.name).join(', '),date:new Date().toISOString()});db.exec('COMMIT');return res.end(JSON.stringify({id}));}catch(e){db.exec('ROLLBACK');throw e;}}
 if(kind==='cheques'){
 if(!body.beneficiary?.trim()||!Number.isFinite(body.amount)||body.amount<=0)throw Error('Chèque invalide');
 const currency=JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get()?.data||'{}').currency||'MAD';
 body.words=amountToWords(body.amount,currency);body.city='Rabat';
 }
 if(body.id!==undefined){
 if(currentUser.role!=='admin'){res.writeHead(403);return res.end(JSON.stringify({error:'Accès administrateur requis'}));}
 const old=list(kind).find(x=>x.id===body.id);if(!old)throw Error('Élément introuvable');
 const updated={...old,...body,active:old.active!==false,updatedAt:new Date().toISOString(),updatedBy:currentUser.name};delete updated.expectedStock;if(kind==='products'&&removeProductImage){updated.imageId=null;updated.imageName='';updated.imageUrl='';}
 db.exec('BEGIN');try{if(productImage){updated.imageId=Number(db.prepare('INSERT INTO product_images(name,mime,content) VALUES(?,?,?)').run(productImage.name,productImage.mime,productImage.bytes).lastInsertRowid);updated.imageName=productImage.name;}save(kind,updated,old.id);auditRecord(db,kind,old,updated,currentUser,'Modification','Correction via le formulaire');db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}return res.end(JSON.stringify({id:old.id}));
 }
 if(kind==='products'){db.exec('BEGIN');try{if(productImage){body.imageId=Number(db.prepare('INSERT INTO product_images(name,mime,content) VALUES(?,?,?)').run(productImage.name,productImage.mime,productImage.bytes).lastInsertRowid);body.imageName=productImage.name;}const id=save(kind,{...body,active:true,createdAt:new Date().toISOString(),createdBy:currentUser.name});db.exec('COMMIT');return res.end(JSON.stringify({id}));}catch(e){db.exec('ROLLBACK');throw e;}}
 return res.end(JSON.stringify({id:save(kind,{...body,active:true})}));
 }
 const file=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!['index.html','cpo-link-import.js','jumia-excel-reconcile.js','jumia-listing-content.js','edit-button-icons.js','button-progress.js','jumia-listing-state.js','jumia-listing-price.js','jumia-multi-store.js','app-notifications.js','app.js','bank-import.js','personal-finance.js','personal-report.js','finance-categories.js','personal-loans.js','style.css','login.js','login-history.js','sales-history.js','sold-products.js','jumia-trends.js','telegram-import.js','telegram-private-import.js','telegram-availability.js','whatsapp.js','invoice-share.js','supplier-stock.js','jumia-product-status-test.js','jumia-auto-rupture.js','jumia-price-control.js','jumia-policy.js','jumia-prohibited.js','jumia-campaign.js','beautymarket-import.js','beautymarket-bestsellers.js','beautymarket-brands.js','supplier-brand-catalog.js','jumia-batch.js','article-jumia.js','article-ai.js','jumia-content.js','jumia-content-editor.js','jumia-pricing-fees.js','price-alerts.js','supplier-email-settings.js','jumia-api-connection.js','jumia-api-order-check.js','product-autocomplete.js','product-pickers.js','product-type.js','product-image-controls.js','purchase-reference.js','purchase-fees.js','session-activity.js','product-quantity.js','purchase-drafts.js','purchase-history-filters.js','product-audit.js','form-submission.js','barcode-scanner.js','zxing-browser.min.js','zxing-browser.LICENSE','google-complete.js','charges.js','amount-words.js','cheque-print.js','admin-records.js','return-refund.js','settlement-math.js','settlements.js','jumia-math.js','jumia-out-of-stock.js','jumia.js','jumia-import.js','jumia-delegate.js','delegate-purchases.js','jumia-delivery-requests.js','delivery-pricing.js','jumia-temporary-math.js','jumia-temporary.js'].includes(file)){res.writeHead(404);return res.end();}
 if(/\.(js|css)$/.test(file)&&url.searchParams.get('v')===appRelease.assetsVersion)res.setHeader('Cache-Control','private, max-age=31536000, immutable');
 if(file==='index.html')recordVisit({db,req,res,user:currentUser,page:'/',secure:cookieName.startsWith('__Host-')});
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');const content=fs.readFileSync(path.join(__dirname,'public',file));res.end(file.endsWith('.html')?versionHtml(content.toString('utf8'),appRelease):content);
 }catch(e){res.writeHead(e.status||400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}
});
initialization.then(()=>server.listen(process.env.PORT||3000,process.env.HOST||'127.0.0.1',()=>console.log('GestStock démarré'))).catch(error=>{console.error(error.message);process.exit(1);});
