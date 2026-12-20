(function(root){
const groups=[
  {
    "name": "1. Produits cosmétiques & soins (blanchissants / dangereux)",
    "items": [
      "Crèmes blanchissantes à base de mercure",
      "Crème Beauté Faiza",
      "Crème Éclaircissante New Face",
      "Crème Beauté Herbes Noor / Lata",
      "Crème Nettoyante White Pearl Plus",
      "Crème Blanchissante Silken",
      "Crème de Nuit Collagène Plus Vitamine E",
      "Crème Temulawak",
      "Natural 99 Plus Vitamine E",
      "Crème de Jour/Nuit Jiaoli",
      "Crème Blanqueadora Lisso",
      "Glutathione (avec extrait raisin)",
      "Crème Due, Golden Pearl, Hoor!, Lisso, Jiaulihuic",
      "Cleome White, Aneeza Gold, Pearl & Lotus",
      "Crème Ginseng et Perle",
      "Crème Éclaircissante au Thé Vert / Blanc duf",
      "Crème ou produit Anti Acné"
    ]
  },
  {
    "name": "2. Médical & santé",
    "items": [
      "Équipement médical (Kits de test (glycémie, Kit de grossesse, etc…)",
      "Échantillons médicaux",
      "Trétinoïne, Hydroquinone",
      "Hormones (stéroïdes, HGH)",
      "Mélatonine +2mg",
      "Stéthoscope",
      "Nébulisateur",
      "Glucomètre",
      "Produit Nasal (Nettoyeur de Nez, Aspirateur de Nez)",
      "Minoxidil 5%",
      "Seringue"
    ]
  },
  {
    "name": "3. Armes & sécurité",
    "items": [
      "Jouets en forme d’armes",
      "Menottes",
      "Gaz lacrymogène / Pepper Spray",
      "Tasers",
      "Boucliers de police",
      "Dispositifs de crochetage",
      "Uniformes militaires"
    ]
  },
  {
    "name": "4. Électronique & accessoires",
    "items": [
      "Drones",
      "Bloqueurs de signaux",
      "IPTV / ISD (Exemple : BeInSport, Netflix, Shahid, etc…)",
      "Cartes SIM",
      "Traceur GPS"
    ]
  },
  {
    "name": "5. Produits liés au tabac / nicotine",
    "items": [
      "Tabac",
      "Cigarettes",
      "Cigarettes électroniques",
      "Produits à base de nicotine"
    ]
  },
  {
    "name": "6. Produits dangereux / chimiques",
    "items": [
      "Explosifs / feux d’artifice / Pétards",
      "Carburants",
      "Substances toxiques",
      "Produits radioactifs",
      "Piles endommagées",
      "Réactifs de laboratoire",
      "Déchets"
    ]
  },
  {
    "name": "7. Bijoux, devises & pierres",
    "items": [
      "Devise",
      "Diamants bruts"
    ]
  },
  {
    "name": "8. Autres produits divers",
    "items": [
      "Jouets sexuels",
      "Nourriture (certains cas)",
      "Lanternes célestes",
      "Viande",
      "Plantes vivantes",
      "Jeux Vidéo (Piraté, Hacké, non officiel)",
      "Broncho-Élixir",
      "Pulvérisateur",
      "Micro GSM Espion",
      "CARTOUCHES DE GAZ"
    ]
  }
];
const source='https://vendorhub.jumia.ma/fr/produits-interdits/';
function norm(v){return String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^؀-ۿ\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim();}
function has(text,term){return (' '+norm(text)+' ').includes(' '+norm(term)+' ');}
const rules=[
 ['Crème Beauté Faiza',['faiza']],['Crème Éclaircissante New Face',['new face']],['Herbes Noor / Lata',['herbes noor','herbes lata']],['White Pearl Plus',['white pearl plus']],['Crème Silken',['creme silken','silken cream']],['Crème Temulawak',['temulawak']],['Natural 99 Plus Vitamine E',['natural 99']],['Crème Jiaoli / Jiaulihuic',['jiaoli','jiaulihuic']],['Crème Lisso',['creme lisso','lisso cream']],['Crème Due / Golden Pearl / Hoor!',['creme due','golden pearl','hoor']],['Cleome White / Aneeza Gold / Pearl & Lotus',['cleome white','aneeza gold','pearl lotus','pearl and lotus']],['Crème Ginseng et Perle',['ginseng et perle','ginseng and pearl']],['Crème éclaircissante au thé vert / blanc d’œuf',['creme eclaircissante au the vert','creme eclaircissante au blanc d oeuf']],
 ['Produit anti-acné',['anti acne','antiacne','acne treatment']],['Trétinoïne / Hydroquinone',['tretinoine','tretinoin','hydroquinone','هيدروكينون','تريتينوين']],['Hormones et stéroïdes',['steroide','steroides','steroid','steroids','hgh']],['Échantillons médicaux',['echantillon medical','echantillons medicaux']],['Kits de test médical',['test de grossesse','kit de grossesse','pregnancy test','test de glycemie','kit glycemie']],['Stéthoscope',['stethoscope']],['Nébulisateur',['nebulisateur','nebulizer']],['Glucomètre',['glucometre','glucometer']],['Produit nasal',['nettoyeur de nez','aspirateur de nez','nasal aspirator','neti pot','spray nasal','nettoyeur nasal']],['Seringue',['seringue','seringues','syringe','syringes']],
 ['Jouets en forme d’armes',['pistolet jouet','jouet pistolet','toy gun','fusil jouet','طائرة بدون طيار مسلحة']],['Menottes',['menottes','handcuffs']],['Gaz lacrymogène / Pepper Spray',['gaz lacrymogene','pepper spray']],['Taser',['taser','tasers']],['Bouclier de police',['bouclier de police','police shield']],['Dispositifs de crochetage',['kit de crochetage','dispositif de crochetage','lock picking']],['Uniforme militaire',['uniforme militaire','uniformes militaires','military uniform']],
 ['Drone',['drone','drones','طائرة بدون طيار']],['Bloqueur de signaux',['bloqueur de signaux','signal jammer']],['IPTV / ISD',['iptv','isd']],['Carte SIM',['carte sim','cartes sim','sim card']],['Traceur GPS',['traceur gps','gps tracker']],['Tabac et cigarettes',['tabac','tobacco','cigarette','cigarettes','cigarette electronique','vape','vaping']],['Nicotine',['nicotine','نيكوتين']],['Explosifs et artifices',['explosif','explosifs','feu d artifice','feux d artifice','petard','petards']],['Produit radioactif',['radioactif','radioactive']],['Piles endommagées',['pile endommagee','piles endommagees','damaged battery']],['Réactifs de laboratoire',['reactif de laboratoire','reactifs de laboratoire']],['Diamants bruts',['diamant brut','diamants bruts','rough diamond']],['Jouets sexuels',['jouet sexuel','jouets sexuels','sex toy','sex toys']],['Lanterne céleste',['lanterne celeste','lanternes celestes','sky lantern']],['Plantes vivantes',['plante vivante','plantes vivantes','live plant']],['Jeux vidéo non officiels',['jeu video pirate','jeu video hacke','pirated game','jeu video non officiel','jeux video pirates','jeux video hackes']],['Broncho-Élixir',['broncho elixir']],['Micro GSM espion',['micro gsm espion']],['Cartouches de gaz',['cartouche de gaz','cartouches de gaz','cartouche gaz','cartouches gaz']]
];
function check(input={},words=[]){const found=[],identity=[['Nom du produit',input.name],['Article d’origine',input.sourceName],['Marque',input.brand],['Marque d’origine',input.sourceBrand]],texts=[...identity.filter(([field])=>field!=='Article d’origine'&&field!=='Marque d’origine'),['Description',input.description],['Points forts',input.pointsForts],...Object.entries(input.attributes||{}).map(([key,value])=>[key,value])],add=(kind,level,label,field)=>{if(!found.some(x=>x.kind===kind&&x.label===label))found.push({kind,level,label,field,source:kind==='product'?source:'Mot enregistré'});};
 for(const [label,terms] of rules)for(const [field,text] of identity)if(terms.some(term=>has(text,term)))add('product','block',label,field);
 for(const [field,text] of identity){const value=String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/٪/g,'%').replace(/مينوكسيديل|منوكسيديل/g,'minoxidil').replace(/ميلاتونين/g,'melatonine');if(/\bminoxidil\b/.test(value)){if(Number((value.match(/\bminoxidil\b.{0,20}?(\d+(?:[.,]\d+)?)\s*%/)||value.match(/(\d+(?:[.,]\d+)?)\s*%.{0,20}?\bminoxidil\b/))?.[1]?.replace(',','.'))===5)add('product','block','Minoxidil 5 %',field);else add('product','review','Minoxidil : vérifier la concentration et les règles Jumia',field);}if(/\bmelatonin(?:e)?\b/.test(value)){const dose=value.match(/\bmelatonin(?:e)?\b.{0,20}?(\d+(?:[.,]\d+)?)\s*mg\b/);if(dose&&Number(dose[1].replace(',','.'))>2)add('product','block','Mélatonine au-dessus de 2 mg',field);else if(!dose)add('product','review','Mélatonine : dosage à vérifier (limite indiquée : 2 mg)',field);}
 if(has(text,'glutathione')||has(text,'glutathion'))add('product',has(text,'raisin')||has(text,'grape')?'block':'review','Glutathione avec extrait de raisin — composition à vérifier',field);
 if(has(text,'creme')&&has(text,'nuit')&&has(text,'collagene')&&has(text,'vitamine e'))add('product','block','Crème de nuit collagène plus vitamine E',field);
 for(const term of ['pulverisateur','sprayer','mercure','mercury','carburant','substance toxique','dechets','devise','viande','nourriture'])if(has(text,term))add('product','review','Famille à vérifier : '+term,field);}
 // Ingredient mentions can be safety comparisons or exclusions: request verification rather than infer composition.
 for(const term of ['mercure','mercury','hydroquinone','tretinoine']){const d=norm(input.sourceDescription||'');if(has(d,term)&&!new RegExp('(?:sans|without|free of|ne contient pas) (?:\\w+ ){0,2}'+term+'(?: |$)').test(d))add('product','review','Composition à vérifier : '+term,'Description d’origine');}
 for(const term of ['medical equipment','medical supplies','equipement medical','equipements medicaux','food','alimentation'])if(has(input.category,term))add('product','review','Catégorie à vérifier : '+term,'Catégorie');
 for(const word of words){const label=typeof word==='string'?word:word.term;if(!label)continue;for(const [field,text] of texts)if(has(text,label))add('word','block',label,field);}
 return {blocked:found.some(f=>f.level==='block'),needsReview:found.some(f=>f.level==='review'),findings:found};
}
const api={groups,source,norm,check};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.JumiaPolicy=api;
})(typeof globalThis!=='undefined'?globalThis:this);
