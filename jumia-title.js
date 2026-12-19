// Remove the selected official brand as a complete phrase, preserving other words.
function withoutBrand(title,brand){
 const name=String(title).normalize('NFC'),selected=String(brand||'').normalize('NFC').trim();
 if(!selected)return name.trim();
 const escaped=selected.split(/\s+/u).map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+');
 const pattern=new RegExp('(^|[^\\p{L}\\p{N}\\p{M}])'+escaped+'(?=$|[^\\p{L}\\p{N}\\p{M}])','giu');
 return name.replace(pattern,'$1').replace(/\(\s*\)|\[\s*\]/g,' ').replace(/\s+/gu,' ').replace(/^[\s|,;:–—\-]+|[\s|,;:–—\-]+$/gu,'').trim();
}
module.exports={withoutBrand};
