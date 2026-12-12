(function(root){
'use strict';
const groups={Avatar:'identity',FileCard:'objects',Citation:'evidence',ResultList:'records',ComparisonTable:'options',Metric:'size',DependencyGraph:'dependency',Timeline:'schedule',Preview:'version'};
const byUnit=Object.fromEntries(Object.entries(groups).map(([name,dimension])=>['unit-'+name.toLowerCase(),dimension]));
const retained=new Map();let stash,ready=false;
function park(){if(!stash)return;for(const card of retained.values())if(card.parentElement!==stash){card.hidden=true;stash.append(card);}}
function initialize(){stash=document.createElement('div');stash.hidden=true;stash.dataset.materialStorage='';document.querySelector('#library-data').append(stash);for(const [unit] of Object.entries(byUnit)){const card=document.getElementById(unit);if(!card)continue;if(['unit-avatar','unit-filecard'].includes(unit)){retained.set(unit,card);stash.append(card);}else card.remove();document.querySelector('[data-catalog-unit="'+unit+'"]')?.remove();}for(const layer of ['base','composite']){const count=document.querySelectorAll('#library-'+layer+' .catalog-card').length;document.querySelector('[data-catalog-layer="'+layer+'"] small').textContent=count;}ready=true;}
function markup(id,variant){const unit=id==='identity'?'unit-avatar':id==='objects'?'unit-filecard':null;if(!unit)return null;return '<div class="owned-material-host" data-owned-unit="'+unit+'"></div>';}
function mount(panel){const host=panel.querySelector('[data-owned-unit]');if(host){const card=retained.get(host.dataset.ownedUnit);card.hidden=false;host.append(card);}}
function reveal(unit){if(!ready||!byUnit[unit])return false;ReportCatalog.layer('data');ReportVisualAtlas.reveal(byUnit[unit],unit);return true;}
document.addEventListener('click',e=>{const b=e.target.closest('[data-owned-variant]');if(b)ReportVisualAtlas.reveal(b.dataset.ownedVariant==='unit-filecard'?'objects':'identity',b.dataset.ownedVariant);});
root.ReportLibraryOwnership={initialize,park,markup,mount,reveal,byUnit};
})(window);
