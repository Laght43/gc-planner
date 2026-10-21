import { validateCatalog, supportsPromotion } from './catalog.js';
import { ui, localizeCatalogData, getLang } from './i18n.js';

// A separate catalog editor. Saving is transactional: consumer refs are checked by onSave.
export function createAdmin({ getCatalog, onSave, escape: esc, icon, download, toast }) {
  let draft = null, dirty = false, section = 'units', kind = '', heroId = '', search = '';
  const getSections = () => {
    const a = ui().admin;
    return [['units',a.secUnits],['promotions',a.secPromotions],['categories',a.secCategories],['roles',a.secRoles],['currencies',a.secCurrencies],['targetModes',a.secTargetModes]];
  };
  const uid = prefix => `${prefix}-${crypto.randomUUID()}`;
  const select = (path, value, options, blank = null) => `<select data-admin-path="${path}">${blank !== null ? `<option value="">${esc(blank)}</option>` : ''}${options.map(o=>`<option value="${esc(o.id)}" ${o.id===value?'selected':''}>${esc(o.name)}</option>`).join('')}</select>`;
  const input = (path, value, type='text', extra='') => `<input data-admin-path="${path}" type="${type}" value="${esc(value ?? '')}" ${extra}>`;
  const check = (path, value) => `<input type="checkbox" data-admin-path="${path}" ${value?'checked':''} aria-label="${esc(ui().admin.ariaEnabled)}">`;
  const remove = (list, index, label) => `<button type="button" class="icon-button" data-admin-action="remove" data-list="${list}" data-index="${index}" aria-label="${esc(ui().admin.ariaRemove(label))}">${icon('trash')}</button>`;
  function start() { if (!draft) draft=structuredClone(getCatalog()); }
  function field(el) {
    const path=el.dataset.adminPath.split('.');let obj=draft;
    for(const key of path.slice(0,-1)){if(!Object.hasOwn(obj,key))throw new Error(ui().admin.errUnknownField);obj=obj[key];}
    const key=path.at(-1);if(!Object.hasOwn(obj,key))throw new Error(ui().admin.errUnknownField);
    obj[key]=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
    if(key==='currencyId' && obj[key]==='')obj[key]=null;
  }
  function capture() { if(draft)document.querySelectorAll('[data-admin-path]').forEach(field); }
  function optionsPage() {
    const a = ui().admin, sections = getSections(), fixed=section==='targetModes';
    return `<div class="section-heading"><h2>${sections.find(s=>s[0]===section)[1]}</h2>${fixed?'':`<button type="button" class="button secondary" data-admin-action="add-option">${icon('plus')} ${a.btnAddOption}</button>`}</div>
      ${fixed?`<p class="muted">${a.targetModesHint}</p>`:''}
      <div class="table-wrap admin-table"><table><thead><tr><th>${section==='dhModes'?a.thDhLevel:a.thStableId}</th><th>${a.thDisplayName}</th><th>${a.thEnabled}</th><th></th></tr></thead><tbody>${draft[section].map((o,i)=>`<tr><td>${section==='dhModes'?input(`${section}.${i}.id`,o.id,'text',`inputmode="numeric" pattern="[0-9]{1,2}" aria-label="${esc(a.ariaDhLevel)}"`):`<code>${esc(o.id)}</code>`}</td><td>${input(`${section}.${i}.name`,o.name,'text',`maxlength="100" aria-label="${esc(a.ariaOptionName)}" required`)}</td><td>${check(`${section}.${i}.enabled`,o.enabled)}</td><td>${fixed?'':remove(section,i,o.name)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function unitsPage() {
    const a = ui().admin;
    const visible=draft.units.map((u,i)=>({u,i})).filter(({u})=>(!kind||u.kind===kind)&&(!search||u.name.toLowerCase().includes(search.toLowerCase())));
    return `<div class="admin-toolbar"><label>${a.filterCategory}<select id="admin-kind"><option value="">${a.allCategories}</option>${draft.categories.map(c=>`<option value="${esc(c.id)}" ${c.id===kind?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><label>${a.searchLabel}<input id="admin-search" value="${esc(search)}" placeholder="${esc(a.searchPlaceholder)}"></label><button type="button" class="button secondary" data-admin-action="add-unit">${icon('plus')} ${a.btnAddUnit}</button></div>
      <p class="muted">${a.unitsHint}</p>
      <div class="table-wrap admin-table"><table><thead><tr><th>${a.thBaseUnit}</th><th>${a.thCategory}</th><th>${a.thMaxLevel}</th><th>${a.thCurrency}</th><th>${a.thNotes}</th><th>${a.thAvailable}</th><th></th></tr></thead><tbody>${visible.map(({u,i})=>`<tr><td>${input(`units.${i}.name`,u.name,'text',`maxlength="100" aria-label="${esc(a.ariaBaseUnitName)}" required`)}<small class="admin-id">${esc(u.id)}</small></td><td>${select(`units.${i}.kind`,u.kind,draft.categories)}</td><td>${input(`units.${i}.maxLevel`,u.maxLevel,'number',`min="1" max="1000000000" step="1" placeholder="${esc(a.placeholderUnspecified)}" aria-label="${esc(a.ariaMaxLevel)}"`)}</td><td>${select(`units.${i}.currencyId`,u.currencyId,draft.currencies,a.placeholderUnspecified)}</td><td><textarea data-admin-path="units.${i}.notes" maxlength="2000" aria-label="${esc(a.ariaNotes)}">${esc(u.notes)}</textarea></td><td>${check(`units.${i}.enabled`,u.enabled)}</td><td>${remove('units',i,u.name)}</td></tr>`).join('')}</tbody></table></div>
      ${!visible.length?`<div class="empty small">${a.emptyUnitsCategory}</div>`:''}`;
  }
  function promotionsPage() {
    const a = ui().admin;
    const heroes=draft.units.filter(u=>u.kind==='hero');
    if(!heroes.some(u=>u.id===heroId))heroId=heroes[0]?.id ?? '';
    const unit=draft.units.find(u=>u.id===heroId),index=draft.units.indexOf(unit);
    return `<div class="admin-toolbar"><label>${a.labelBaseHero}<select id="admin-hero">${heroes.map(u=>`<option value="${u.id}" ${u.id===heroId?'selected':''}>${esc(u.name)}</option>`).join('')}</select></label>${unit?`<button type="button" class="button secondary" data-admin-action="add-promotion">${icon('plus')} ${a.btnAddPromotion}</button>`:''}</div><p class="muted">${a.promotionsHint}</p>
    ${unit?`<div class="table-wrap admin-table"><table><thead><tr><th>${a.thPromotionFor(esc(unit.name))}</th><th>${a.thStableId}</th><th>${a.thAvailable}</th><th></th></tr></thead><tbody>${unit.promotions.map((p,i)=>`<tr><td>${input(`units.${index}.promotions.${i}.name`,p.name,'text',`maxlength="100" aria-label="${esc(a.ariaPromotionName)}" required`)}</td><td><code>${esc(p.id)}</code></td><td>${check(`units.${index}.promotions.${i}.enabled`,p.enabled)}</td><td>${remove(`units.${index}.promotions`,i,p.name)}</td></tr>`).join('')}</tbody></table></div>${!supportsPromotion(unit)?`<div class="empty small">${a.emptyHeroPromotions}</div>`:''}`:`<div class="empty small">${a.emptyNoHeroes}</div>`}`;
  }
  function categoriesPage() {
    const a = ui().admin;
    return `<div class="section-heading"><h2>${a.categoriesHeading}</h2><button type="button" class="button secondary" data-admin-action="add-category">${icon('plus')} ${a.btnAddCategory}</button></div><p class="muted">${a.categoriesHint}</p><div class="table-wrap admin-table"><table><thead><tr><th>${a.thCategoryId}</th><th>${a.thName}</th><th>${a.thMaxSlots}</th><th></th></tr></thead><tbody>${draft.categories.map((c,i)=>`<tr><td><code>${esc(c.id)}</code></td><td>${input(`categories.${i}.name`,c.name,'text',`maxlength="100" aria-label="${esc(a.ariaCategoryName)}" required`)}</td><td>${input(`categories.${i}.slotLimit`,c.slotLimit,'number',`min="1" max="100" step="1" aria-label="${esc(a.ariaSlotLimit)}" placeholder="${esc(a.placeholderUnspecified)}"`)}</td><td>${remove('categories',i,c.name)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  return {
    render() {
      start();
      const a = ui().admin, sections = getSections();
      return `<div class="page-heading"><div><div class="eyebrow">${a.eyebrow}</div><h1>${a.title}</h1><p>${a.sub}</p></div><div class="heading-actions"><button class="button secondary" data-admin-action="discard">${a.btnDiscard}</button><button class="button primary" data-admin-action="save">${icon('save')} ${a.btnSave}</button></div></div><div class="admin-scope notice">${icon('info')}<span>${a.scopeNotice}</span></div><div class="admin-tabs filter-tabs">${sections.map(([id,name])=>`<button data-admin-action="section" data-section="${id}" class="${section===id?'selected':''}">${name}</button>`).join('')}</div><section class="panel admin-panel"><form id="admin-form">${section==='units'?unitsPage():section==='promotions'?promotionsPage():section==='categories'?categoriesPage():optionsPage()}</form></section><div class="admin-footer"><span id="admin-dirty" role="status">${dirty?a.statusDirty:a.statusClean}</span><div><button class="button secondary" data-admin-action="export">${icon('download')} ${a.btnExportCatalog}</button><label class="button secondary file-button">${icon('upload')} ${a.btnImportCatalog}<input id="admin-import" type="file" accept=".json,application/json"></label></div></div><p class="muted">${a.footerNote}</p>`;
    },
    hasChanges:()=>dirty,
    discard(){draft=null;dirty=false;},
    syncLang(){if(draft)localizeCatalogData(draft,getLang());},
    input(event) { if(!event.target.dataset.adminPath)return;field(event.target);dirty=true;const el=document.querySelector('#admin-dirty');if(el)el.textContent=ui().admin.statusDirty; },
    async change(event) {
      if(event.target.id==='admin-kind'){capture();kind=event.target.value;return true;}
      if(event.target.id==='admin-search'){capture();search=event.target.value;return true;}
      if(event.target.id==='admin-hero'){capture();heroId=event.target.value;return true;}
      if(event.target.id==='admin-import') {
        const file=event.target.files[0];if(!file)return false;
        if(file.size>5*1024*1024)throw new Error(ui().admin.errCatalogOver5Mb);
        const imported=validateCatalog(JSON.parse(await file.text()));
        if(confirm(ui().admin.confirmImportCatalog)){draft=structuredClone(imported);dirty=true;return true;}
        event.target.value='';
      }
      return false;
    },
    async click(button) {
      const action=button.dataset.adminAction;if(!action)return false;start();capture();
      if(action==='section'){section=button.dataset.section;return true;}
      if(action==='discard'){if(!dirty||confirm(ui().admin.confirmDiscard)){draft=null;dirty=false;}return true;}
      if(action==='save') {
        if(!document.querySelector('#admin-form').reportValidity())return false;
        validateCatalog(draft);await onSave(structuredClone(draft));dirty=false;toast(ui().admin.toastCatalogSaved);return true;
      }
      if(action==='export'){validateCatalog(draft);download(JSON.stringify(draft,null,2),'catalog.json');return false;}
      if(action==='add-unit'){draft.units.push({id:uid('unit'),name:'',kind:kind||'hero',enabled:true,maxLevel:null,currencyId:null,promotions:[],icon:'target',color:'teal',notes:''});}
      if(action==='add-promotion')draft.units.find(u=>u.id===heroId).promotions.push({id:uid('promotion'),name:'',enabled:true});
      if(action==='add-category')draft.categories.push({id:uid('category'),name:'',slotLimit:null});
      if(action==='add-option'){
        const id=section==='dhModes'?String(Array.from({length:100},(_,i)=>i).find(i=>!draft.dhModes.some(d=>d.id===String(i)))):uid('option');
        draft[section].push({id,name:'',enabled:true});
      }
      if(action==='remove') {
        if(!confirm(ui().admin.confirmRemoveEntry))return false;
        const path=button.dataset.list.split('.');let list=draft;for(const key of path)list=list[key];list.splice(Number(button.dataset.index),1);
      }
      dirty=true;return true;
    }
  };
}
