import {watchPhoneFields} from './phone-fields.mjs';
export const workspaceTheme=String.raw`
.qb-phone-field{position:relative;display:block;width:100%;min-width:0}
.qb-phone-field>input{padding-left:55px!important;width:100%}
.qb-phone-prefix{position:absolute;left:13px;top:50%;transform:translateY(-50%);z-index:1;color:#53647a;font:600 14px/1 system-ui,sans-serif;pointer-events:none;border-right:1px solid #cbd3df;padding-right:8px}
:host([data-quickbill-mobile]){font-family:Inter,system-ui,sans-serif;color:#202124;--ink:#202124;--muted:#62656b;--navy:#18365f;--brand:#18365f;--bg:#fff;--paper:#fff;--soft:#f1f1f0;--side:#f5f5f4;--line:#e5e5e5}
.qb-mobile-screen{font-family:Inter,system-ui,sans-serif;color:#202124;min-width:0;font-size:var(--qb-font-body,13px)}
.qb-mobile-screen :is(button,input,select,textarea){font-family:inherit}
.qb-mobile-screen svg.ico,.qb-mobile-dialog svg.ico{fill:none;stroke:currentColor;stroke-width:1.8}
.qb-mobile-screen :is(h1,h2,h3){color:#202124}
.qb-mobile-screen h1{font-size:var(--qb-font-page,24px);line-height:1.2;font-weight:750;letter-spacing:-.8px}
.qb-mobile-screen h2{font-size:var(--qb-font-section,14px);font-weight:700}
.qb-mobile-screen :is(.sub,.muted,.note,small){color:#62656b}
.qb-mobile-screen :is(button,.btn):not(.ghost):not(.link):not(.receiptid){min-height:40px}
.qb-mobile-screen :is(input:not([type=checkbox]),select){min-height:44px;font-size:14px;border-radius:10px}
.qb-mobile-screen :is(.panel,.card){box-shadow:none;border-color:#e5e5e5;border-radius:14px}
.qb-mobile-dialog{font-family:Inter,system-ui,sans-serif!important}
.qb-mobile-dialog :is(input,select,textarea){font-family:inherit;font-size:16px;min-height:46px}
.qb-mobile-dialog :is(button,.btn){min-height:44px}
.qb-mobile-screen :is(.tabs,.seg){scrollbar-width:none}
.mobile-report-total{padding:22px 0 24px;border-bottom:1px solid #e5e5e5;margin-bottom:20px}
.mobile-report-total>span{display:block;color:#62656b;font-size:13px}
.mobile-report-total>strong{display:block;font-size:36px;font-weight:750;letter-spacing:-1.3px;color:#27292d;margin:9px 0 12px;overflow-wrap:anywhere}
.mobile-report-total>div{display:flex;gap:22px;color:#62656b;font-size:12px}
.mobile-payments>div{position:relative;display:flex;justify-content:space-between;gap:12px;padding:15px 0 19px;border-bottom:1px solid #e5e5e5;font-size:14px}
.mobile-payments>div i{position:absolute;bottom:0;left:0;height:3px;border-radius:2px;background:#27292d;max-width:100%}
.mobile-payments>div:nth-child(2) i{background:#ed1c2e}
.qb-mobile-screen .tabs::-webkit-scrollbar{display:none}
.qb-mobile-screen .qb-mobile-sort{display:none}
.qb-mobile-screen .qb-section-picker{display:none}

:host([data-quickbill-mobile]){background:#fff}
.qb-mobile-screen{background:#fff}
.qb-mobile-screen:is(.main,.content,.products-workspace,.settings-workspace,.receipts-workspace){padding:22px 24px}
.qb-mobile-screen table[data-mobile-table] tbody tr:nth-child(even){background:#fafafa}
.qb-mobile-screen button:hover:not(.primary):not(.active):not(.whatsapp-action):not(.product):not(.textbtn):not(.link){background:#f5f5f4}
.qb-mobile-screen :is(.seg,.quick,.modes,.photo,.cats button:not(.active),.customer,.total,.stepbox,.cart-columns,.cash-summary,.callout,.paperwrap,.paper-preview,.initials,.avatar,.regtag){background:#f5f5f4}
.qb-mobile-screen :is(.badge.blue,.badge:not(.green):not(.amber):not(.red):not(.purple),.tag:not(.green):not(.amber):not(.red):not(.purple):not(.teal)){background:#f1f1f0}
.qb-mobile-screen .tabs button.active{background:#ededed}
.qb-mobile-screen th{background:#f5f5f4}
.qb-mobile-screen .add{background:#efefee}
.qb-mobile-screen .product:hover,.qb-mobile-screen tbody tr:hover{background:#fafafa}
.qb-mobile-dialog::backdrop{background:#24211e66}
.qb-mobile-dialog :is(.total,.cash-summary,.stepbox,.customer,.callout){background:#f5f5f4}

.qb-mobile-screen :is(.panelhead,.rhead,.header) p.sub{display:none}
.qb-mobile-screen :is(.panelhead,.modalhead,.modalfoot){padding:14px 16px}
.qb-mobile-screen .panel{margin-bottom:14px}
.qb-mobile-screen :is(button.primary,.cats button.active),.qb-mobile-dialog button.primary{background:#18365f;border-color:#18365f;color:#fff}
.qb-mobile-screen button.primary:hover,.qb-mobile-dialog button.primary:hover{background:#244875;border-color:#244875}
.qb-mobile-screen :is(.chartcol .column,.sales-bar){background:#73777d}
.qb-mobile-screen :is(input,select,textarea):focus-visible,.qb-mobile-dialog :is(input,select,textarea):focus-visible{outline:2px solid #73767b;outline-offset:2px;border-color:#73767b}
@media(max-width:600px){
.qb-mobile-screen[data-surface=transactions] .rtable>.panelhead,.qb-mobile-screen[data-surface=customers] .rtable>.panelhead{display:none}
.qb-mobile-screen[data-surface=products] .panelhead h2,.qb-mobile-screen[data-surface=purchases] .panelhead>div:first-child h2{display:none}
.qb-mobile-screen[data-surface=purchases] .panelhead>div:first-child:empty{display:none}
.qb-mobile-screen .modalhead p.sub,.qb-mobile-screen .panel:has(.receipt-layout)>.panelhead{display:none}

.qb-mobile-screen:is(.main,.content,.products-workspace,.settings-workspace,.receipts-workspace){padding:16px 16px 20px;max-width:100%;width:100%}
.qb-mobile-screen :is(.header,.rhead){gap:14px;align-items:flex-start;margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid #e5e5e5}
.qb-mobile-screen :is(.header,.rhead)>div{max-width:100%;min-width:0}
.qb-mobile-screen :is(.regstatus,.register-label,.foot,.footnote,.rfoot,.datecaption,.tablefoot>span:last-child){display:none}
.qb-mobile-screen :is(.header-actions,.rstatus,.actions){gap:8px}
.qb-mobile-screen :is(.panelhead,.rtools,.toolbar){padding:12px;gap:8px}
.qb-mobile-screen :is(.rtitle,.header>div:first-child){flex:1 1 auto}
.qb-mobile-screen[data-surface=reports] .toolbar{padding:0;display:block}
.qb-mobile-screen[data-surface=reports] .filters{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%}
.qb-mobile-screen[data-surface=reports] .quick{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:4px;gap:2px;border-radius:12px}
.qb-mobile-screen[data-surface=reports] .quick button{padding:10px 4px;font-size:11px;min-height:40px;white-space:normal}
.qb-mobile-screen[data-surface=reports] .field{display:grid;gap:6px;min-width:0;font-size:11px}
.qb-mobile-screen[data-surface=reports] .field input{width:100%;min-width:0}
.qb-mobile-screen[data-surface=reports] .toolbar>.right{margin-top:10px;display:flex;justify-content:flex-end}
.qb-mobile-screen[data-surface=reports] .overviewgrid{display:block}
.qb-mobile-screen[data-surface=reports] .panel{margin-bottom:16px}
.qb-mobile-screen[data-surface=reports] .header-right{width:auto}
.qb-mobile-screen[data-surface=reports] .header{display:flex;flex-direction:row;flex-wrap:nowrap;align-items:center}
.qb-mobile-screen[data-surface=reports] .header>div:first-child{flex:1 1 auto;min-width:0}
.qb-mobile-screen[data-surface=reports] .header-right{flex:0 0 auto;max-width:max-content;text-align:right}
.qb-mobile-screen[data-surface=reports] .header-actions{display:flex;grid-template-columns:none;justify-content:flex-end}
.qb-mobile-screen[data-surface=reports] .header-actions button{font-size:12px;padding:10px 12px}
.qb-mobile-screen[data-surface=reports] .chartlabel{font-size:10px}
.qb-mobile-screen[data-surface=customers] .qb-section-picker{padding:12px 12px 0;margin:0}
.qb-mobile-screen[data-surface=customers] .rtools{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr) auto;gap:8px}
.qb-mobile-screen[data-surface=customers] .rtools .rsearch{grid-column:1/-1;width:100%}
.qb-mobile-screen[data-surface=customers] .rtools select{width:100%;min-width:0;font-size:12px;padding-left:8px}
.qb-mobile-screen[data-surface=customers] .rtools .reset{font-size:11px;padding:4px 0;min-width:0}
.qb-mobile-screen[data-surface=customers] .rsummary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:14px}
.qb-mobile-screen[data-surface=customers] .rsummary .tileicon{display:none}
.qb-mobile-screen[data-surface=customers] .rsummary .kpi{min-height:92px;padding:12px}
.qb-mobile-screen[data-surface=customers] .rsummary .kpitop{font-size:11px;line-height:1.4;min-height:30px}
.qb-mobile-screen[data-surface=customers] .rsummary .kpinote{display:none}
.qb-mobile-screen[data-surface=customers] .rsummary .value{font-size:22px;margin-top:5px}


.qb-mobile-screen[data-surface=customers] .rhead{display:flex;flex-wrap:nowrap;align-items:center}
.qb-mobile-screen[data-surface=customers] .rtitle{flex:1 1 auto;min-width:0}
.qb-mobile-screen[data-surface=customers] .rstatus{flex:0 0 auto;width:auto;margin:0}
.qb-mobile-screen[data-surface=customers] .rstatus .btn{font-size:12px;padding:10px 12px}
.qb-mobile-screen[data-surface=stock] table[data-mobile-table] tr{grid-template-columns:repeat(3,minmax(0,1fr))}
.qb-mobile-screen[data-surface=stock] table[data-mobile-table] td:first-child{grid-column:1/-1}
.qb-mobile-screen[data-surface=stock] table[data-mobile-table] td:nth-child(3){display:none}
.qb-mobile-screen[data-surface=stock] table[data-mobile-table] td:nth-child(2)::after{content:' ' attr(data-unit)}
.qb-mobile-screen[data-surface=purchases] .purchase-history table[data-mobile-table] tr{position:relative}
.qb-mobile-screen[data-surface=purchases] .purchase-history table[data-mobile-table] td:first-child{padding-right:130px!important;min-height:40px;display:flex;align-items:center}
.qb-mobile-screen[data-surface=purchases] .purchase-history table[data-mobile-table] td:last-child{position:absolute;right:16px;top:16px;max-width:130px}
.qb-mobile-screen[data-surface=billing]{padding:8px 10px 0;gap:8px}
.qb-mobile-screen[data-surface=billing] .quick-order-header{margin:0;padding:0 0 8px;gap:6px 10px}
.qb-mobile-screen[data-surface=billing] .header h1{font-size:23px;letter-spacing:-.6px}
.qb-mobile-screen[data-surface=billing] .orderbar{margin:0;padding:0;gap:0}
.qb-mobile-screen[data-surface=billing] .tabs{margin:0;padding:0;gap:6px}
.qb-mobile-screen[data-surface=billing] .tabs button{min-height:36px;padding:6px 12px;font-size:12px}
.qb-mobile-screen[data-surface=billing] .workspace{gap:7px}
.qb-mobile-screen[data-surface=billing] .menutop{padding:8px;gap:6px}
.qb-mobile-screen[data-surface=billing] .menutop :is(input[type=search],button){min-height:40px}
.qb-mobile-screen[data-surface=billing] .menutop input[type=search]{font-size:14px}
.qb-mobile-screen[data-surface=billing] .menutop .search .ico{top:12px}
.qb-mobile-screen[data-surface=billing] .cats{padding-bottom:1px;gap:5px;scrollbar-width:none}
.qb-mobile-screen[data-surface=billing] .cats::-webkit-scrollbar{display:none}
.qb-mobile-screen[data-surface=billing] .cats button{min-height:36px;font-size:12px;padding:6px 10px}
.qb-mobile-screen[data-surface=billing] .quick-header-controls button{min-height:40px;height:40px;font-size:12px}
.qb-mobile-screen[data-surface=billing] .product .photo{aspect-ratio:2.3}
.qb-mobile-screen[data-surface=billing] .product .pbody{padding:8px;gap:4px}
.qb-mobile-screen[data-surface=billing] .products.list{gap:6px}
.qb-mobile-screen[data-surface=billing] .products.list .product{min-height:76px}
.qb-mobile-screen[data-surface=billing] .products.list .product .photo{width:clamp(60px,17vw,76px);height:76px;aspect-ratio:auto;flex:none}
.qb-mobile-screen[data-surface=billing] .products.list .quick-list-body{padding:6px 8px;gap:8px}
.qb-mobile-screen[data-surface=billing] .products.list .quick-list-details{gap:2px}
.qb-mobile-screen[data-surface=billing] .products.list .pname{min-height:0;line-height:1.25}
.qb-mobile-screen[data-surface=billing] .cart-head{padding:10px}
.qb-mobile-screen[data-surface=billing] .cart .cartmeta{display:none}
.qb-mobile-screen[data-surface=billing] .customer{padding:6px 8px}
.qb-mobile-screen[data-surface=billing] .cart-foot{padding:8px 10px;gap:5px}

.qb-mobile-screen[data-surface=billing] .header-actions button{min-height:40px}
.qb-mobile-screen[data-surface=billing] .product img{height:88px;object-fit:cover}
.qb-mobile-screen[data-surface=billing] .product .pname{font-size:13px;font-weight:650;min-height:38px;line-height:1.35}
.qb-mobile-screen[data-surface=billing] .products.list .pname{min-height:0;line-height:1.25}
.qb-mobile-screen[data-surface=billing] .product .price{font-size:14px;font-weight:700}
.qb-mobile-screen[data-surface=billing] .product .add{width:34px;height:34px;display:grid;place-items:center;border-radius:9px}
.qb-mobile-screen[data-surface=billing] input{font-size:16px}
.qb-mobile-screen[data-surface=billing] .cart :is(.cart-columns,.orderline){grid-template-columns:92px minmax(80px,1fr) minmax(70px,1fr);gap:6px}
.qb-mobile-screen[data-surface=billing] .cart .cart-columns span:first-child{display:none}
.qb-mobile-screen[data-surface=billing] .cart .cart-columns span:nth-child(2){text-align:center}
.qb-mobile-screen[data-surface=billing] .cart .orderline .name{grid-column:1/-1;font-size:13px;font-weight:650;line-height:1.4;overflow-wrap:break-word}
.qb-mobile-screen[data-surface=billing] .cart .orderline{padding:10px 0}
.qb-mobile-screen[data-surface=billing] .cart .orderline .price-edit input{width:100%;font-size:14px;min-height:44px}
.qb-mobile-screen[data-surface=billing] .cart .orderline .amount{font-size:13px;overflow-wrap:anywhere;white-space:normal}
.qb-mobile-screen :is(.tabs,.seg){display:flex;flex-wrap:nowrap;overflow-x:auto;max-width:100%;gap:5px}
.qb-mobile-screen .tabs button{white-space:nowrap;flex-shrink:0;min-height:42px;padding:10px 13px;font-size:13px}
.qb-mobile-screen .tablewrap{overflow:visible}
.qb-mobile-screen [data-mobile-section-nav]{display:none!important}
.qb-mobile-screen .qb-section-picker{display:grid;gap:6px;margin-bottom:12px;font-size:11px;font-weight:600;color:#62656b}
 .qb-mobile-screen .qb-section-picker select{width:100%;min-height:44px;font-size:14px;background:#fff;border:1px solid #e5e5e5;border-radius:11px;padding:11px 13px;color:#27292d}
.qb-mobile-screen[data-surface=transactions] .qb-section-picker{padding:14px;margin:0;border-bottom:1px solid #e5e5e5}
.qb-mobile-screen .qb-mobile-sort{display:block;padding:0 16px 12px;color:#27292d;font-size:12px}
.qb-mobile-sort summary{cursor:pointer;min-height:36px;padding:9px 0}
.qb-mobile-sort>div{display:flex;gap:8px;flex-wrap:wrap}
.qb-mobile-sort button{font-size:12px;padding:8px 12px;border:1px solid #e5e5e5;border-radius:8px;background:#fff}
.qb-mobile-screen table[data-mobile-table]{display:block;width:100%;min-width:0!important;white-space:normal}
.qb-mobile-screen table[data-mobile-table] thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.qb-mobile-screen table[data-mobile-table] tbody{display:block;width:100%}
.qb-mobile-screen table[data-mobile-table] tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;padding:13px 14px;border-bottom:1px solid #e5e5e5}
.qb-mobile-screen table[data-mobile-table] td{border:0!important;padding:0!important;min-width:0!important;max-width:none!important;text-align:left;white-space:normal;overflow-wrap:anywhere;font-size:14px}
.qb-mobile-screen table[data-mobile-table] td:first-child{grid-column:1/-1;font-size:15px}
.qb-mobile-screen table[data-mobile-table] td[data-label]::before{content:attr(data-label);display:block;font-size:11px;line-height:1.5;font-weight:500;color:#62656b;margin-bottom:3px}
.qb-mobile-screen table[data-mobile-table] td:first-child::before,.qb-mobile-screen table[data-mobile-table] td:last-child::before{display:none}
.qb-mobile-screen table[data-mobile-table] td:last-child:has(button){grid-column:1/-1}
.qb-mobile-screen table[data-mobile-table] td[colspan]{grid-column:1/-1}
.qb-mobile-screen table[data-mobile-table] .row{gap:8px}
.qb-mobile-screen table[data-mobile-table] :is(.iconbtn,.rowactions button){width:40px;min-height:40px}
.qb-mobile-screen[data-surface=products] .panelhead{align-items:stretch;gap:10px}
.qb-mobile-screen[data-surface=products] .productname small{display:none}
.qb-mobile-screen[data-surface=products] .panelhead>.toolbar{display:grid;grid-template-columns:minmax(0,1fr);width:100%;gap:8px;padding:0}
.qb-mobile-screen[data-surface=products] .toolbar :is(input,select){width:100%;min-width:0}
.qb-mobile-screen[data-surface=products] .actions button{display:flex;align-items:center;justify-content:center;gap:4px;height:48px;min-height:48px;padding:8px 4px;line-height:1.25}
.qb-mobile-screen[data-surface=products] .actions button svg{width:14px;height:14px;flex:none}
.qb-mobile-screen[data-surface=products] table[data-mobile-table] tr{position:relative;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.qb-mobile-screen[data-surface=products] table[data-mobile-table] td:first-child{padding-right:136px!important;min-height:44px;display:flex;align-items:center}
.qb-mobile-screen[data-surface=products] table[data-mobile-table] td:last-child{position:absolute;right:14px;top:13px;max-width:128px}
.qb-mobile-screen[data-surface=products] .rowactions{gap:4px}
.qb-mobile-screen[data-surface=products] .productname{gap:8px}
.qb-mobile-screen[data-surface=products] table[data-mobile-table] td:is(:nth-child(2),:nth-child(3),:nth-child(6)){display:none}
.qb-mobile-screen[data-surface=products] table[data-mobile-table] td:nth-child(7) button{font-size:11px;padding:4px;min-height:40px}
.qb-mobile-screen[data-surface=products] table[data-mobile-table] td:nth-child(7) .tag{padding:3px 4px}
.qb-mobile-screen[data-surface=customers] table[data-mobile-table] td:is(:nth-child(3),:nth-child(4)){display:none}
.qb-mobile-screen .tablefooter,.qb-mobile-screen .tablefoot{padding:12px 14px;gap:10px}
.qb-mobile-dialog{max-width:calc(100vw - 20px)!important;max-height:calc(100dvh - 20px)!important;border-radius:18px!important}
.qb-mobile-dialog .modalhead{padding:16px!important}
.qb-mobile-dialog .modalbody{padding:16px!important}
.qb-mobile-dialog .modalfoot{padding:12px 16px!important}
}
@media(max-width:400px){.qb-mobile-screen[data-surface=products] .productname>.thumb{display:none}}
@media screen and (max-width:700px){
 .qb-mobile-screen[data-surface]{font-size:var(--qb-font-body,13px)}
 .qb-mobile-screen[data-surface] :is(.header,.rhead) h1{font-size:var(--qb-font-page,24px)}
 .qb-mobile-screen[data-surface] h2,.qb-mobile-screen[data-surface=billing] .cart h2{font-size:var(--qb-font-section,14px)}
 .qb-mobile-screen[data-surface] :is(.btn,.actions button,.header-actions button,.tabs button,.rtools button,.modalfoot button,.quick-header-controls button,.quick-payment-actions button){font-size:var(--qb-font-label,12px)}
 .qb-mobile-screen[data-surface] :is(input:not([type=checkbox]),select,textarea),.qb-mobile-dialog :is(input:not([type=checkbox]),select,textarea){font-size:var(--qb-font-input,15px)}
 .qb-mobile-screen[data-surface] .formfield,.qb-mobile-screen[data-surface] .formrow label{font-size:var(--qb-font-label,12px)}
 .qb-mobile-screen[data-surface] table[data-mobile-table] td,.qb-mobile-screen[data-surface] table[data-mobile-table] td:first-child{font-size:var(--qb-font-body,13px)}
 .qb-mobile-screen[data-surface=customers] .rsummary .value{font-size:21px}
 .qb-mobile-screen[data-surface=customers] .customer button{font-size:13px}
 .qb-mobile-screen[data-surface=billing] .cart .orderline .price-edit input{font-size:14px}
 .mobile-report-total>strong{font-size:var(--qb-font-metric,32px);color:#18365f}
 .qb-mobile-dialog :is(.modalhead,.dialog-heading) h2{font-size:17px}
 .qb-mobile-dialog .total strong{font-size:20px}
 .qb-mobile-screen[data-surface=customers] .rsummary .kpi:nth-child(2) .value{color:#99631e}
 .qb-mobile-screen[data-surface=customers] .rsummary .kpi:nth-child(4) .value{color:#23745e}
}
.qb-mobile-screen[data-surface=customers] .rsummary,.qb-mobile-screen[data-surface=customers] .rtable>.panelhead{display:none}
.qb-mobile-screen[data-surface] table[data-simple-list]{display:block;width:100%;min-width:0!important;white-space:normal}
.qb-mobile-screen[data-surface] table[data-simple-list] thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody{display:block;width:100%}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody tr{display:grid;grid-template-columns:minmax(0,1fr) 40px;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #e5e5e5;background:#fff}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody td{display:none!important;border:0!important;padding:0!important;min-width:0!important}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody td:first-child{display:block!important;grid-column:1;grid-row:1;font-size:13px;padding:0!important;min-height:0;max-width:none!important}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody td:first-child{width:auto!important}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody td:last-child{display:block!important;position:static;grid-column:2!important;grid-row:1;max-width:40px}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody td::before{display:none!important}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody td[colspan]{grid-column:1/-1!important;max-width:none}
.qb-mobile-screen[data-surface] table[data-simple-list] tbody td:first-child>small,.qb-mobile-screen[data-surface] table[data-simple-list] .productname small,.qb-mobile-screen[data-surface] table[data-simple-list] .customer small{display:none}
.qb-mobile-screen[data-surface] table[data-simple-list] .customer{background:none;padding:0;gap:10px}
.qb-mobile-screen[data-surface] table[data-simple-list] .initials{width:32px;height:32px;font-size:11px;background:#e8f4ee;color:#276b54;flex:none}
.qb-mobile-screen[data-surface] table[data-simple-list] .customer button{font-size:13px;text-align:left;font-weight:600}
.qb-mobile-screen[data-surface] table[data-simple-list] .qb-list-secondary{display:block;font-size:12px;font-weight:400;color:#62656b;line-height:1.4;margin-top:4px}
.qb-mobile-screen[data-surface] table[data-simple-list] .actiongroup,.qb-mobile-screen[data-surface] table[data-simple-list] .rowactions,.qb-mobile-screen[data-surface] table[data-simple-list] td:last-child>.row{display:flex;gap:0;justify-content:flex-end}
.qb-mobile-screen[data-surface] table[data-simple-list] td:last-child button{display:none}
.qb-mobile-screen[data-surface] table[data-simple-list] td:last-child button:is([data-act=view],[data-act=viewProduct],[data-act=itemDetail],[data-act=supplierDetail]){display:grid;place-items:center;width:40px;height:40px;min-height:40px;padding:0;border:1px solid #e1e6ec;border-radius:10px;background:#fff;color:#18365f}
.qb-mobile-screen[data-surface] table[data-simple-list=stock] tbody tr{grid-template-columns:minmax(0,1fr) auto 40px}
.qb-mobile-screen[data-surface] table[data-simple-list=stock] tbody td:nth-child(2){display:block!important;grid-column:2;grid-row:1;color:#18365f;font-size:13px;text-align:right;font-weight:600}
.qb-mobile-screen[data-surface] table[data-simple-list=stock] tbody td:nth-child(2)::after{content:' ' attr(data-unit)}
.qb-mobile-screen[data-surface] table[data-simple-list=stock] tbody td:last-child{grid-column:3!important}
.qb-mobile-screen[data-surface] table[data-simple-list=products] .productname{gap:8px}
.qb-mobile-screen[data-surface] table[data-simple-list=products] .productname>.thumb{display:grid;width:32px;height:32px;flex:none}
.qb-mobile-screen[data-surface=purchases] .supplier-panel table[data-simple-list] tbody td:first-child b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qb-mobile-screen .product-detail-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.qb-mobile-dialog .product-detail .summaryrow{gap:16px}

.quick-reports .header-actions .refresh-only{display:grid;place-items:center;width:40px;min-width:40px;height:40px;padding:0}
.quick-reports .header-actions .refresh-only svg{width:18px;height:18px}
.quick-reports .toolbar>.right{display:none}
@media(max-width:600px){
 .qb-mobile-screen[data-surface=reports] .header{margin-bottom:8px;padding-bottom:8px}
 .qb-mobile-screen[data-surface=reports] .header-actions{display:flex;gap:6px}
 .qb-mobile-screen[data-surface=reports] .header-actions button{min-height:40px}
 .qb-mobile-screen[data-surface=reports] .toolbar{margin-bottom:8px}
 .qb-mobile-screen[data-surface=reports] .filters{gap:8px}
 .qb-mobile-screen[data-surface=reports] .quick button{min-height:36px}
 .qb-mobile-screen[data-surface=reports] .field{gap:3px}
 .qb-mobile-screen[data-surface=reports] .field input{min-height:40px}
 .qb-mobile-screen[data-surface=reports] .qb-section-picker{gap:4px;margin-bottom:5px}
 .qb-mobile-screen[data-surface=reports] .qb-section-picker select{min-height:40px;padding:8px 11px}
 .qb-mobile-screen[data-surface=reports] .mobile-report-total{padding:10px 0 14px;margin-bottom:10px}
 .qb-mobile-screen[data-surface=reports] .mobile-report-total>strong{margin:4px 0 6px}
 .qb-mobile-screen[data-surface=reports] .panel{margin-bottom:12px}
}
@media(max-width:370px){.qb-mobile-screen[data-surface=reports] .header h1{font-size:21px}}
@media(max-width:700px){
 .toast:not(#modalToast){position:fixed;left:16px;right:16px;bottom:calc(94px + env(safe-area-inset-bottom,0px));width:auto;max-width:calc(100vw - 32px);text-align:center;z-index:120}
}

`;
export function polishWorkspace(host,kind){
 if(!host)return ()=>{};
 host.dataset.quickbillMobile='';
 const root=host.shadowRoot||host;
 const stopPhoneFields=host.shadowRoot&&kind!=='billing'?watchPhoneFields(root):()=>{};
 const css=document.createElement('style');css.textContent=workspaceTheme;root.append(css);
 function enhance(){
  if(!css.isConnected)root.append(css);
  const surface=root.querySelector('.main,.content')||host;
  surface.classList.add('qb-mobile-screen');surface.dataset.surface=kind;
  root.querySelectorAll('dialog,.modal[role=dialog],.dialog-shell').forEach(dialog=>dialog.classList.add('qb-mobile-dialog'));
  if(kind==='billing')return;
  root.querySelectorAll('#tabs,.settings-nav,nav[aria-label="Receipt views"]').forEach(nav=>{
   const buttons=[...nav.querySelectorAll('button')];if(buttons.length<=3)return;
   let picker=nav.previousElementSibling;
   if(!picker?.classList.contains('qb-section-picker')){
    picker=document.createElement('label');picker.className='qb-section-picker';
    const label={reports:'Report section',settings:'Settings section',customers:'Customer view',transactions:'Bill status'}[kind]||'Section';
    const caption=document.createElement('span');caption.textContent=label;const select=document.createElement('select');select.setAttribute('aria-label',label);picker.append(caption,select);nav.before(picker);
    select.addEventListener('change',()=>{const current=[...nav.querySelectorAll('button')];current[Number(select.value)]?.click();if(!select.isConnected)queueMicrotask(()=>root.querySelector('.qb-section-picker select')?.focus({preventScroll:true}));});
   }
   nav.dataset.mobileSectionNav='';
   const select=picker.querySelector('select'),signature=buttons.map(b=>b.textContent+'|'+b.className+'|'+b.getAttribute('aria-pressed')+'|'+b.getAttribute('aria-selected')).join('~');
   if(picker.dataset.signature!==signature){
    select.replaceChildren(...buttons.map((button,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=button.textContent.replace(/\s+/g,' ').trim();option.selected=button.classList.contains('active')||button.getAttribute('aria-selected')==='true'||button.getAttribute('aria-pressed')==='true';return option;}));picker.dataset.signature=signature;
   }
  });
  root.querySelectorAll('.tablewrap table').forEach(table=>{
   if(table.closest('.modalbody')||table.closest('.paper'))return;
   table.dataset.mobileTable='';
   const headers=[...table.querySelectorAll('thead th')].map(h=>h.textContent.replace(/[↕↑↓]/g,'').trim());
   const sorts=[...table.querySelectorAll('thead button')];
   if(sorts.length){
    const filterPanel=(kind==='customers'||kind==='transactions')?root.querySelector('.filter-disclosure'):null;
    let bar=filterPanel?.querySelector('.qb-mobile-sort')??table.previousElementSibling;
    if(!bar?.classList.contains('qb-mobile-sort')){bar=document.createElement('details');bar.className='qb-mobile-sort';bar.innerHTML='<summary>Sort options</summary><div></div>';if(filterPanel)filterPanel.append(bar);else table.before(bar);}
    const signature=sorts.map(button=>button.outerHTML).join('');
    if(bar.dataset.signature!==signature){bar.querySelector('div').replaceChildren(...sorts.map(button=>button.cloneNode(true)));bar.dataset.signature=signature;}
   }
   const simple=(kind==='customers'&&headers.length===8)||(kind==='products'&&headers.length===8)||(kind==='stock'&&headers.length===6)||(kind==='purchases'&&table.closest('.supplier-panel'));
   if(simple)table.dataset.simpleList=kind;
   if(simple)table.querySelectorAll('tbody tr').forEach(row=>{
    if(row.children.length<2)return;
    const first=row.children[0],target=kind==='customers'?first.querySelector('.customer>div'):kind==='products'?first.querySelector('.productname>div'):first;
    const text=kind==='customers'?row.children[1].textContent.trim():kind==='products'?row.children[3].textContent.trim():kind==='purchases'?(row.children[1].childNodes[0]?.textContent||'').trim():'';
    if(target&&text){let secondary=target.querySelector('.qb-list-secondary');if(!secondary){secondary=document.createElement('span');secondary.className='qb-list-secondary';target.append(secondary);}if(secondary.textContent!==text)secondary.textContent=text;}
   });
   table.querySelectorAll('tbody tr').forEach(row=>[...row.children].forEach((cell,index)=>{
    if(headers[index])cell.dataset.label=headers[index];
    if(kind==='stock'&&index===1)cell.dataset.unit=row.children[2]?.textContent.trim()||'';
   }));
  });
 }
 enhance();
 const observer=new MutationObserver(enhance);observer.observe(root,{childList:true,subtree:true});
 return ()=>{observer.disconnect();stopPhoneFields();};
}
