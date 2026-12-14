function normalizeProviderKey(provider,value){const name=provider==='gemini'?'Gemini':'OpenAI';if(!['gemini','openai'].includes(provider))throw Error('Fournisseur IA invalide.');const invalid=()=>Error('Clé '+name+' API invalide. Copiez uniquement la clé du fournisseur sélectionné.');if(typeof value!=='string'||value.length>8192)throw invalid();const clean=value.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g,'');if(provider==='openai'){if(!/^sk-[A-Za-z0-9_\-]{15,500}$/.test(clean))throw invalid();}else if(clean.length<20||clean.length>4096||!/^[\x21-\x7e]+$/.test(clean)||/^sk-/i.test(clean)||/^[a-z][a-z0-9+.-]*:\/\//i.test(clean)||/["'{}\[\]<>`\\]/.test(clean))throw invalid();return clean;}
function requestFor(provider,{apiKey,model,instructions,text,jpeg,schema}){
 if(provider==='gemini'){
  if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}$/.test(model))throw Error('Modèle Gemini configuré invalide.');
  return {url:'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',options:{method:'POST',headers:{'x-goog-api-key':apiKey,'Content-Type':'application/json'},signal:AbortSignal.timeout(90000),body:JSON.stringify({systemInstruction:{parts:[{text:instructions}]},contents:[{role:'user',parts:[{text},{inlineData:{mimeType:'image/jpeg',data:jpeg.toString('base64')}}]}],generationConfig:{responseMimeType:'application/json',responseJsonSchema:schema,maxOutputTokens:16000}})}};
 }
 return {url:'https://api.openai.com/v1/responses',options:{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},signal:AbortSignal.timeout(90000),body:JSON.stringify({model,store:false,max_output_tokens:6500,instructions,input:[{role:'user',content:[{type:'input_text',text},{type:'input_image',image_url:'data:image/jpeg;base64,'+jpeg.toString('base64'),detail:'auto'}]}],text:{format:{type:'json_schema',name:'article_description',strict:true,schema}}})}};
}
function outputFor(provider,raw){
 if(provider==='gemini'){
  if(raw.promptFeedback?.blockReason)throw Error('Gemini n’a pas pu produire ce listing pour ces données. Vérifiez le titre et la photo.');
  const candidate=raw.candidates?.[0];if(!candidate)throw Error('Aucune proposition exploitable renvoyée par Gemini.');
  if(candidate.finishReason&&candidate.finishReason!=='STOP')throw Error(candidate.finishReason==='MAX_TOKENS'?'Réponse Gemini incomplète : limite de génération atteinte. Réessayez avec des informations plus concises.':'Gemini n’a pas pu terminer la proposition. Vérifiez le titre et la photo.');
  return (Array.isArray(candidate.content?.parts)?candidate.content.parts:[]).filter(p=>typeof p.text==='string'&&p.thought!==true).map(p=>p.text).join('');
 }
 if(raw.status&&raw.status!=='completed')throw Error('Réponse OpenAI incomplète. Réessayez.');
 return (Array.isArray(raw.output)?raw.output:[]).filter(v=>v.type==='message').flatMap(v=>Array.isArray(v.content)?v.content:[]).filter(c=>c.type==='output_text').map(c=>c.text).join('');
}
function providerError(provider,status){const name=provider==='gemini'?'Gemini':'OpenAI';if(status===401||status===403||provider==='gemini'&&status===400)return Error(provider==='gemini'?'Gemini a refusé la clé ou la requête. Vérifiez la clé Google AI Studio, ses restrictions et le modèle configuré.':'Clé OpenAI refusée. Vérifiez la clé et ses permissions.');if(status===429)return Error(provider==='gemini'?'Quota ou limite Gemini atteint. Consultez les limites de débit et la facturation dans Google AI Studio, puis réessayez plus tard.':'Quota ou limite OpenAI atteint. Vérifiez la facturation API puis réessayez plus tard.');if(status===404)return Error('Modèle '+name+' indisponible pour ce projet. Vérifiez le modèle configuré sur le serveur.');return Error('Génération '+name+' indisponible (HTTP '+status+').');}
module.exports={normalizeProviderKey,requestFor,outputFor,providerError};
