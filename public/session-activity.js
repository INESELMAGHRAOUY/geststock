(()=>{let expiry=0,lastSent=0,lastActivity=Date.now(),sending=false,activityTimer=null,expiryTimer=null;
 function scheduleExpiry(){clearTimeout(expiryTimer);if(expiry)expiryTimer=setTimeout(check,Math.min(Math.max(expiry-Date.now()+100,1000),2147483647));}
 async function request(activity){if(sending)return;sending=true;try{const response=await fetch('/api/session/'+(activity?'activity':'status'),{method:activity?'POST':'GET',credentials:'same-origin',headers:activity?{'Content-Type':'application/json'}:{},...(activity?{body:'{}'}:{})});if(response.status===401){location.replace('/login');return;}if(!response.ok)return;const data=await response.json();expiry=data.expiresAt;if(activity)lastSent=Date.now();scheduleExpiry();}catch{expiryTimer=setTimeout(check,30000);}finally{sending=false;}}
 function check(){request(false);}
 function used(event){if(!event.isTrusted||document.hidden)return;lastActivity=Date.now();clearTimeout(activityTimer);if(lastActivity-lastSent>=60000){request(true);return;}activityTimer=setTimeout(()=>{if(lastActivity>lastSent)request(true);},Math.max(1000,60000-(Date.now()-lastSent)));}
 for(const event of ['pointerdown','keydown','input','wheel','touchstart','pointermove'])document.addEventListener(event,used,{passive:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
 // Opening the authenticated app is activity; subsequent background checks never extend it.
 request(!document.hidden);
})();
