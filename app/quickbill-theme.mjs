import {watchPhoneFields} from './phone-fields.mjs';
const key = 'eromart.quickbill.theme';
const shadowCSS = `
.qb-phone-field{position:relative;display:block;width:100%;min-width:0}
.qb-phone-field>input{padding-left:55px!important;width:100%}
.qb-phone-prefix{position:absolute;left:13px;top:50%;transform:translateY(-50%);z-index:1;color:#53647a;font:600 14px/1 system-ui,sans-serif;pointer-events:none;border-right:1px solid #cbd3df;padding-right:8px}
:host(.qb-dark) .qb-phone-prefix{color:#c2cfdf;border-color:#516073}
:host(.qb-dark){--ink:#e9eef6;--muted:#a9b5c5;--line:#3c4654;--side:#151c25;--brand:#79a9e8;color:#e9eef6;background:#151c25}
:host(.qb-dark) :is(.app,.main,.workspace,.menu,.cart,.panel,.card,.modal,.dialog,.dialog-shell,.menutop,.toolbar,.header,.products,.filters,.list,.table,.summary,.cashier,.sheet,.receipt,.section,.content){background-color:#151c25!important;color:#e9eef6!important;border-color:#3c4654!important}
:host(.qb-dark) :is(.product,.orderline,.payment-row,.payment-entry,.badge,.tile,.seg,.tab,.item,.stat,.metric,.customer,.filter,.search,.formfield,.payment-feedback){background-color:#222b36!important;color:#e9eef6!important;border-color:#3c4654!important}
:host(.qb-dark) :is(button,input,select,textarea){background-color:#222b36!important;color:#e9eef6!important;border-color:#465365!important}
:host(.qb-dark) :is(h1,h2,h3,p,span,small,label,b,strong,th,td,summary){color:#e9eef6!important}
:host(.qb-dark) :is(.muted,.sub,.hint,.secondary,.note){color:#acb9c9!important}
:host(.qb-dark) :is(.primary,button.active,button[aria-current="page"]){background-color:#315d93!important;color:#fff!important;border-color:#4577b4!important}
:host(.qb-dark) :is(.error,.danger){color:#ff9ba4!important}
:host(.qb-dark) :is(.success,.paid,.cash-ok){color:#7fe0b2!important}
:host(.qb-dark) :is(.toast){background:#254c7b!important;color:#fff!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;bottom:calc(94px + env(safe-area-inset-bottom))!important;text-align:center;max-width:calc(100vw - 32px)}
:host(.qb-dark) .product .add{background:#315d93!important;color:#fff!important;border-color:#4577b4!important}
:host(.qb-dark) .product:disabled .add{background:#344151!important;color:#a9b5c5!important}
:host(.qb-dark) .catalog-remove{background:#31445a!important;color:#fff!important}
:host(.qb-dark) :is(tr,td,th){background:#1c2530!important;color:#e9eef6!important;border-color:#3c4654!important}
:host(.qb-dark) :is(tr:nth-child(even),tr:nth-child(even) td){background:#222d39!important}
:host(.qb-dark) :is(.quick,.checkout-footer,.modalfoot,.quick-checkout .total){background:#222b36!important;color:#e9eef6!important;border-color:#3c4654!important}
:host(.qb-dark) :is(.tag,.badge,.pill,.status,.initials){background:#2b3c4e!important;color:#e9eef6!important;border-color:#3c4654!important}
:host(.qb-dark) :is(.empty,.empty-state){color:#acb9c9!important}
:host(.qb-dark) :is(input[type=date],input[type=time]){color-scheme:dark}
:host(.qb-dark) ::-webkit-scrollbar{background:#151c25}
:host(.qb-dark) ::-webkit-scrollbar-thumb{background:#4b5968;border-radius:8px}
`;
const enhancedPhoneRoots=new WeakSet();
function syncSurfaces() {
  for (const node of document.querySelectorAll('*')) {
    if (!node.shadowRoot) continue;
    if (!enhancedPhoneRoots.has(node.shadowRoot)) { watchPhoneFields(node.shadowRoot); enhancedPhoneRoots.add(node.shadowRoot); }
    node.classList.toggle('qb-dark', document.body.classList.contains('qb-dark'));
    if (!node.shadowRoot.querySelector('style[data-qb-dark]')) {
      const style=document.createElement('style');
      style.dataset.qbDark='';
      style.textContent=shadowCSS;
      node.shadowRoot.append(style);
    }
  }
}
let observer;
export function darkMode() { return document.body.classList.contains('qb-dark'); }
export function setDarkMode(enabled) {
  document.body.classList.toggle('qb-dark',Boolean(enabled));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',enabled?'#111820':'#ffffff');
  try {localStorage.setItem(key,enabled?'dark':'light');} catch {}
  syncSurfaces();
}
export function initQuickbillTheme() {
  let saved='light';
  try {saved=localStorage.getItem(key)||'light';} catch {}
  setDarkMode(saved==='dark');
  observer ??= new MutationObserver(syncSurfaces);
  observer.observe(document.body,{childList:true,subtree:true});
}
