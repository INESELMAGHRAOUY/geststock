const jumiaProhibitedGroups=[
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
function jumiaProhibitedNormalize(value){return String(value).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('fr').trim();}
function jumiaProhibitedList(query='',category=''){const terms=jumiaProhibitedNormalize(query).split(/\s+/).filter(Boolean);let count=0;const html=jumiaProhibitedGroups.map((group,i)=>{if(category!==''&&String(i)!==category)return '';const items=group.items.filter(item=>terms.every(term=>jumiaProhibitedNormalize(group.name+' '+item).includes(term)));count+=items.length;return items.length?`<section class="panel"><h4>${esc(group.name)}</h4><ul>${items.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></section>`:'';}).join('');return {count,html:html||'<p>Aucun produit correspondant à votre recherche.</p>'};}
function jumiaProhibitedMarkup(){const list=jumiaProhibitedList();return `<section class="panel" data-jumia-prohibited><h3>Produits interdits sur Jumia Maroc</h3><p>Liste de référence issue de <a href="https://vendorhub.jumia.ma/fr/produits-interdits/" target="_blank" rel="noopener noreferrer">VendorHub Jumia Maroc — Produits interdits</a>. Consultez cette source pour les règles en vigueur et leurs précisions.</p><label>Rechercher un produit ou une famille<input type="search" data-prohibited-search placeholder="Ex. Faiza, mélatonine, minoxidil, drone…" autocomplete="off"></label><label>Famille<select data-prohibited-category><option value="">Toutes les familles</option>${jumiaProhibitedGroups.map((group,i)=>`<option value="${i}">${esc(group.name)}</option>`).join('')}</select></label><p data-prohibited-count role="status" aria-live="polite">${list.count} entrée(s) · ${jumiaProhibitedGroups.length} familles</p><div data-prohibited-results>${list.html}</div></section>`;}
if(typeof document!=='undefined')for(const type of ['input','change'])document.addEventListener(type,e=>{if(!e.target.matches('[data-prohibited-search],[data-prohibited-category]'))return;const panel=e.target.closest('[data-jumia-prohibited]'),list=jumiaProhibitedList(panel.querySelector('[data-prohibited-search]').value,panel.querySelector('[data-prohibited-category]').value);panel.querySelector('[data-prohibited-results]').innerHTML=list.html;panel.querySelector('[data-prohibited-count]').textContent=list.count+' entrée(s) trouvée(s)';});
