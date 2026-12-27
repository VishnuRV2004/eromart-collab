export default "\n:host{--brand:#193a6a;--ink:#18263b;--muted:#657184;--line:#e2e6ed;--soft:#e5ebf5;--green:#237650;--amber:#a25b18;--side:#f4f6f9}\n*{box-sizing:border-box}\n:host{margin:0;font:14px/1.45 'Segoe UI',Arial,sans-serif;color:var(--ink);background:#fff}\nbutton,input,select,textarea{font:inherit}\nbutton{cursor:pointer;min-height:42px;border:1px solid var(--line);border-radius:8px;background:white;color:var(--ink);font-weight:600;padding:9px 13px}\nbutton:hover:not(:disabled){background:#f4f7fb;border-color:#b9c8dc}\nbutton:disabled{opacity:.45;cursor:not-allowed}\nbutton.primary{background:var(--brand);color:white;border-color:var(--brand)}\nbutton.primary:hover:not(:disabled){background:#142e55}\nbutton.active{background:var(--soft);color:var(--brand);border-color:#cbd7e9}\nbutton.danger{color:#a92c36}\nbutton:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #193a6a;outline-offset:2px}\ninput,select,textarea{width:100%;border:1px solid #dce1e9;border-radius:7px;padding:10px 11px;min-height:44px;color:var(--ink);background:white}\nh1,h2,h3,p{margin:0}\nh1{font-size:29px;letter-spacing:-.7px;line-height:1.2}\nh2{font-size:18px}\nh3{font-size:15px}\n.muted,small{color:var(--muted)}\nsmall{font-size:12px}\n.row{display:flex;align-items:center;gap:8px}\n.spread{justify-content:space-between}\n.wrap{flex-wrap:wrap}\n.grow{flex:1;min-width:0}\n.app{display:flex;height:100dvh;min-height:0}\n.side{width:216px;flex-shrink:0;background:var(--side);border-right:1px solid var(--line);padding:22px 14px;display:flex;flex-direction:column;overflow:auto}\n.brand{width:145px;height:53px;background:white;border-radius:9px;border-top:3px solid var(--brand);display:grid;place-items:center}\n.brand img{width:120px;height:37px;object-fit:contain}\n.side small{margin:8px 0 22px}\n.navlabel{font-size:11px;text-transform:uppercase;letter-spacing:.5px;font-weight:700;color:var(--muted);padding:10px 12px 6px}\n.nav{display:flex;align-items:center;gap:12px;text-align:left;background:transparent;border:0;margin:2px 0;padding:11px 12px;font-weight:500}\n.nav.active{background:var(--soft);color:var(--brand);font-weight:700}\n.ico{width:19px;height:19px;display:inline-block;vertical-align:middle;flex-shrink:0;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}\n.register{margin-top:auto;padding:15px 9px 0;border-top:1px solid var(--line)}\n.main{min-width:0;flex:1;display:flex;flex-direction:column;padding:22px 26px 18px;gap:14px;overflow:hidden}\n.header{display:flex;justify-content:space-between;align-items:center;gap:12px}\n.header p{color:var(--muted);margin-top:4px}\n.header-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.regtag{background:#f1f4f7;padding:5px 9px;border-radius:6px;font-size:12px;color:#526174}\n.tabs{display:flex;align-items:center;gap:7px;overflow:auto;flex-shrink:0;scrollbar-width:thin;padding:2px 0}\n.tabs button{white-space:nowrap;min-height:40px}\n.tabs .active{box-shadow:inset 0 -2px var(--brand)}\n.workspace{display:grid;grid-template-columns:minmax(0,1fr) minmax(330px,37%);gap:14px;min-height:0;flex:1}\n.menu,.cart,.panel{border:1px solid var(--line);border-radius:11px;background:white;min-width:0;min-height:0}\n.menu,.cart{display:flex;flex-direction:column;overflow:hidden}\n.menutop{padding:13px;display:flex;flex-direction:column;gap:10px;border-bottom:1px solid var(--line)}\n.modes{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;background:#f3f5f8;padding:4px;border-radius:8px}\n.modes button{border:0;background:transparent;min-height:44px;white-space:nowrap;padding:7px 3px}\n.modes button.active{background:white;color:var(--brand);box-shadow:0 1px 4px #193a6a19}\n.search{position:relative;flex:1;min-width:0}\n.search input{padding-left:36px}\n.search .ico{position:absolute;top:13px;left:10px;color:var(--muted)}\n.cats{display:flex;gap:6px;overflow:auto;padding-bottom:3px;scrollbar-width:thin}\n.cats button{white-space:nowrap;font-size:13px;border-color:transparent;background:#f2f4f7;padding:7px 11px;min-height:40px}\n.cats button.active{background:var(--brand);color:white}\n.menu-scroll{overflow:auto;flex:1;padding:13px;overscroll-behavior:contain}\n.products{display:grid;grid-template-columns:repeat(auto-fill,minmax(143px,1fr));gap:11px}\n.product{position:relative;text-align:left;display:flex;flex-direction:column;padding:0;overflow:hidden;min-width:0;border:1px solid var(--line);border-radius:9px;background:#fff;white-space:normal;align-items:stretch}\n.product:hover{border-color:#8da4c4}\n.photo{width:100%;aspect-ratio:1.65;object-fit:cover;display:block;background:#f2f4f7}\n.placeholder{display:grid;place-items:center;color:#8795a7;font-size:12px;gap:0;align-content:center}\n.placeholder .ico{width:33px;height:33px}\n.pbody{padding:10px;display:flex;flex-direction:column;gap:5px;flex:1}\n.pname{font-weight:650;min-height:38px}\n.veg{width:13px;height:13px;border:1px solid #237650;border-radius:2px;display:inline-grid;place-items:center;color:#237650}\n.veg:after{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}\n.veg.non{color:#b3453f;border-color:#b3453f}\n.code{font-size:11px;color:var(--muted);font-weight:500}\n.price{font-size:16px;color:var(--brand);font-weight:750}\n.add{display:grid;place-items:center;border-radius:6px;background:var(--soft);color:var(--brand);width:29px;height:29px;font-size:19px}\n.stock{font-size:11px;color:var(--muted);font-weight:400}\n.products.list{grid-template-columns:1fr}\n.list .product{flex-direction:row;align-items:center}\n.list .photo{width:82px;height:72px;aspect-ratio:auto}\n.list .pbody{display:grid;grid-template-columns:1fr auto;align-items:center;gap:3px 12px}\n.list .pname{min-height:0}\n.cart-head{padding:14px;border-bottom:1px solid var(--line)}\n.badge{font-size:11px;padding:4px 7px;border-radius:5px;background:#e5ebf5;color:var(--brand);font-weight:650;white-space:nowrap}\n.badge.green{background:#e9f5ed;color:var(--green)}\n.badge.amber{background:#fff1e3;color:var(--amber)}\n.badge.grey{background:#f0f2f5;color:var(--muted)}\n.customer{margin-top:11px;padding:8px 10px;background:#f5f7fa;border:1px solid var(--line);border-radius:7px}\n.customer button{min-height:38px;padding:6px 9px;font-size:12px}\n.cart-items{flex:1;min-height:0;overflow:auto;padding:0 14px;overscroll-behavior:contain}\n.line{padding:13px 0;border-bottom:1px solid var(--line)}\n.line .name{font-weight:650}\n.line .amount{font-weight:700;min-width:80px;text-align:right}\n.qty{display:flex;align-items:center;gap:4px}\n.qty button{width:40px;height:40px;padding:0;font-size:18px}\n.qty span{min-width:22px;text-align:center}\n.line button.link{background:transparent;border:0;padding:4px 0;min-height:30px;font-size:12px;color:var(--brand)}\n.empty{min-height:150px;display:grid;place-content:center;text-align:center;gap:5px;color:var(--muted);padding:20px}\n.empty .ico{width:32px;height:32px;margin:auto;color:#8394ab}\n.cart-foot{padding:13px 14px;border-top:1px solid var(--line);background:white;display:flex;flex-direction:column;gap:8px}\n.total{background:#edf2f8;border-radius:8px;padding:10px 12px;font-size:15px}\n.total strong{font-size:24px;color:var(--brand)}\n.actions{display:flex;gap:7px}\n.actions button{flex:1;white-space:normal;line-height:1.25;min-height:46px}\n.note{font-size:12px;color:var(--muted)}\n.textbtn{border:0;background:transparent;padding:3px 0;min-height:28px;color:var(--brand);font-size:13px}\n.full{width:100%}\n.page{overflow:auto;flex:1;min-height:0}\n.panel{padding:17px}\n.tablegrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:12px}\n.tabletile{text-align:left;display:flex;flex-direction:column;gap:10px;min-height:130px;white-space:normal;padding:13px}\n.tabletile.selected{border:2px solid var(--brand);background:#f5f7fb}\n.tabletile.occupied{border-color:#edcda9}\n.tabletile.bill{border-color:#b6c9e6}\n.tabletile.cleaning{border-color:#d8d1c5}\n.sectionhead{margin:18px 0 10px}\n.tablelayout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start}\n.selection{position:sticky;top:0}\n.guestnum{font-size:27px;font-weight:700;text-align:center;min-width:65px}\n.selection .qty button{width:48px;height:48px}\n.legend{display:flex;gap:14px;flex-wrap:wrap;color:var(--muted);font-size:12px}\n.dot{width:8px;height:8px;border-radius:50%;background:currentColor;display:inline-block;margin-right:5px}\n.billlayout{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,360px);gap:16px;max-width:1050px;margin:auto}\n.billpaper{border:1px solid var(--line);border-radius:10px;padding:24px;min-width:0}\n.receipt-table{width:100%;border-collapse:collapse;margin:16px 0}\n.receipt-table th,.receipt-table td{padding:10px 5px;border-bottom:1px solid var(--line);text-align:left}\n.receipt-table th:last-child,.receipt-table td:last-child{text-align:right}\n.stepbox{padding:16px;border-radius:9px;background:#f5f7fa;margin:12px 0}\n.paystatus{font-size:12px;font-weight:700;color:#a25b18;background:#fff1e3;padding:5px 8px;border-radius:5px}\n.kgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}\n.kcard{border:1px solid var(--line);border-radius:9px;padding:15px;display:flex;flex-direction:column;gap:10px}\n.kcard ul{margin:0;padding-left:20px}\n.modalback{position:fixed;inset:0;background:#182d4c73;z-index:20;display:grid;place-items:center;padding:12px}\n.dialog{width:min(100%,500px);max-height:94dvh;overflow:auto;background:white;border-radius:13px;padding:20px;box-shadow:0 14px 60px #12284230}\n.dialog form{display:flex;flex-direction:column;gap:12px;margin-top:15px}\n.dialog label{display:flex;flex-direction:column;gap:5px;font-weight:600}\n.dialog .close{min-width:42px}\n.methods{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}\n.methods button{padding:8px 3px}\n.toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:30;background:#193a6a;color:white;padding:12px 18px;border-radius:8px;box-shadow:0 4px 20px #0002;max-width:90vw;text-align:center}\n.mobilebar,.mobiletoggle,.mobileclose{display:none}\n.hidden{display:none!important}\n.divider{border-top:1px solid var(--line);margin:12px 0}\n.stack{display:flex;flex-direction:column;gap:10px}\n.error{color:#a92c36;font-size:13px;min-height:0}\n.printonly{display:none}\n\n@media(max-width:1200px){.side{width:76px;padding:18px 9px}\n.brand{width:57px;height:45px}\n.brand img{width:52px}\n.side small,.navlabel,.nav span,.register{display:none}\n.nav{justify-content:center;padding:11px 5px}\n.main{padding:18px 18px 14px}\n.products{grid-template-columns:repeat(auto-fill,minmax(128px,1fr))}\n.workspace{grid-template-columns:minmax(0,1fr) minmax(320px,39%)}\n}\n\n@media(max-width:760px){.app{height:100dvh}\n.side{display:none}\n.main{padding:13px 10px 10px;gap:9px}\n.header h1{font-size:24px}\n.header p{font-size:12px}\n.regtag,.header .date{display:none}\n.header-actions{gap:5px}\n.header-actions button{padding:8px 10px;font-size:12px}\n.mobiletoggle{display:inline-flex}\n.workspace{display:flex;flex-direction:column;position:relative;padding-bottom:62px}\n.menu{flex:1}\n.cart{display:none}\n.workspace.cartopen .menu{display:none}\n.workspace.cartopen .cart{display:flex;flex:1}\n.mobilebar{display:flex;position:absolute;bottom:0;left:0;right:0;z-index:3}\n.mobilebar button{width:100%;display:flex;justify-content:space-between;align-items:center;min-height:52px;padding:10px 14px}\n.menutop{padding:9px;gap:8px}\n.menu-scroll{padding:9px}\n.products{grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}\n.pbody{padding:8px}\n.pname{min-height:34px;font-size:13px}\n.tablelayout,.billlayout{grid-template-columns:1fr}\n.selection{position:static}\n.tablegrid{grid-template-columns:repeat(2,minmax(0,1fr))}\n.panel{padding:12px}\n.billpaper{padding:15px}\n.modes button{font-size:12px}\n.mobileclose{display:inline-flex}\n.receipt-table{font-size:12px}\n.receipt-table th,.receipt-table td{padding:8px 3px}\n.legend{gap:8px}\n.methods button{font-size:12px}\n.header-actions .wide{display:none}\n.total strong{font-size:22px}\n.cart-foot{padding:9px 10px;gap:6px}\n.cart-head{padding:10px}\n.cart-items{padding:0 10px}\n.actions button{font-size:12px}\n.page{padding-bottom:8px}\n}\n\n@media(max-width:370px){.products{grid-template-columns:repeat(2,minmax(0,1fr))}\n.modes button{font-size:11px}\n.header p{display:none}\n.tabletile{padding:10px}\n.cart-foot .note{display:none}\n}\n\n@media print{body>*{display:none!important}\n#printarea{display:block!important;max-width:80mm;margin:0 auto;color:black;font:12px monospace}\n#printarea table{width:100%;border-collapse:collapse}\n#printarea td,#printarea th{text-align:left;padding:4px 0;border-bottom:1px dashed #aaa}\n#printarea td:last-child,#printarea th:last-child{text-align:right}\n#printarea h2{text-align:center}\n}\n\n\n/* Compact, full-screen cashier layout */\n.cashier .side{display:none}\n.cashier .main{padding:14px 18px 12px;gap:9px}\n.cashier h1{font-size:25px;letter-spacing:-.4px}\n.cashier h2{font-size:16px}\n.cashier .header-actions{flex-wrap:nowrap}\n.cashier .header-actions .mobiletoggle{display:inline-flex}\n.cashier .header-actions:has(.navlaunch) .mobiletoggle{display:none}\n.navlaunch{display:inline-flex;align-items:center;justify-content:center}\n.cashier .header-actions button{min-height:40px;padding:8px 11px}\n.orderbar{display:flex;gap:12px;align-items:center;min-width:0;flex-shrink:0}\n.orderbar .modes{flex:0 0 365px}\n.orderbar .tabs{flex:1;min-width:0}\n.orderbar .modes button,.orderbar .tabs button{min-height:38px;padding:6px 10px;font-size:13px}\n.cashier .workspace{grid-template-columns:minmax(0,1fr) minmax(390px,40%);gap:12px}\n.cashier .menutop{padding:10px;gap:8px}\n.cashier .menu-scroll{padding:10px}\n.cashier .products{grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:9px}\n.cashier .products.list{grid-template-columns:1fr}\n.cashier .pbody{padding:7px 9px;gap:3px}\n.cashier .pname{min-height:20px;font-size:13px}\n.cashier .price{font-size:14px}\n.cashier .photo{aspect-ratio:1.95}\n.cashier .stock{font-size:11px}\n.cashier .cats button{min-height:36px;padding:5px 10px}\n.vegfilter{font-size:12px;white-space:nowrap}\n.cashier .cart-head{padding:10px 12px 8px}\n.cartmeta{margin-top:2px;min-height:24px}\n.cartmeta .textbtn{min-height:22px;font-size:12px}\n.itemcount{font-size:12px;font-weight:400;color:var(--muted);margin-left:5px}\n.cashier .customer{margin-top:3px;padding:3px 8px;background:#f7f9fb}\n.cashier .customer button{min-height:30px;padding:3px 7px}\n.cart-columns{display:grid;grid-template-columns:minmax(0,1fr) 102px 84px;gap:8px;padding:6px 12px;background:#f5f7fa;border-bottom:1px solid var(--line);font-size:11px;color:var(--muted);font-weight:600}\n.cart-columns span:nth-child(2){text-align:center}\n.cart-columns span:last-child{text-align:right}\n.cashier .cart-items{padding:0 12px}\n.cashier .orderline{display:grid;grid-template-columns:minmax(0,1fr) 102px 84px;gap:8px;align-items:center;padding:7px 0;min-height:52px}\n.orderline .name{font-size:13px;line-height:1.25}\n.line-meta{display:flex;align-items:center;gap:5px;flex-wrap:wrap;line-height:1.2}\n.line-meta small{font-size:11px}\n.cashier .line-meta .link{font-size:11px;min-height:20px;padding:1px 0}\n.cashier .qty button{width:34px;height:34px;min-height:34px;font-size:16px}\n.cashier .qty{justify-content:center;gap:3px}\n.cashier .qty span{min-width:20px}\n.cashier .orderline .amount{min-width:0;font-size:13px;white-space:nowrap}\n.cashier .cart-foot{padding:8px 12px 10px;gap:5px}\n.cashier .cart-foot .textbtn{min-height:25px;padding:2px 0;font-size:12px}\n.subtotals{font-size:12px;color:var(--muted);gap:4px}\n.subtotals strong{color:var(--ink)}\n.cashier .total{padding:6px 10px;font-size:14px}\n.cashier .total strong{font-size:21px}\n.cashier .actions button{min-height:42px;padding:6px 8px;font-size:13px}\n.waiterlabel{font-weight:600;margin-top:3px}\n.waiterlabel small{font-weight:400}\n.selection .guestnum{font-size:23px}\n.selection .qty button{width:42px;height:42px}\n.selection .stack{gap:8px}\n.selection .divider{margin:5px 0}\n.cashier .billlayout{max-width:1120px}\n.cashier .billpaper{padding:18px}\n.cashier .stepbox h1{font-size:24px}\n\n@media(min-width:761px) and (max-height:800px){.cashier .main{padding:10px 14px;gap:7px}\n.cashier .cart-head{padding:7px 10px 5px}\n.cashier .orderline{min-height:48px;padding:5px 0}\n.cashier .cart-foot{padding:6px 10px;gap:3px}\n.cashier .header-actions button{min-height:36px}\n.cashier .total strong{font-size:19px}\n}\n\n@media(max-width:1000px) and (min-width:761px){.cashier .workspace{grid-template-columns:minmax(0,1fr) minmax(365px,43%)}\n.orderbar .modes{flex-basis:320px}\n.cashier .products{grid-template-columns:repeat(auto-fill,minmax(119px,1fr))}\n}\n\n@media(max-width:760px){.cashier .main{padding:9px 9px 8px;gap:6px}\n.cashier h1{font-size:22px}\n.cashier .header-actions .wide{display:none}\n.cashier .header-actions button{min-height:38px;font-size:12px;padding:6px 9px}\n.orderbar{flex-direction:column;gap:4px;align-items:stretch}\n.orderbar .modes{flex:0 0 auto}\n.orderbar .tabs{flex:0 0 auto}\n.orderbar .modes button,.orderbar .tabs button{min-height:35px;padding:5px 8px;font-size:12px}\n.cashier .workspace{padding-bottom:48px}\n.cashier .mobilebar button{min-height:44px;padding:6px 11px}\n.cashier .menutop{padding:7px;gap:6px}\n.cashier .menu-scroll{padding:7px}\n.cashier .products{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}\n.cashier .products.list{grid-template-columns:1fr}\n.cashier .cart-head{padding:7px 9px}\n.cashier .cart-items{padding:0 9px}\n.cashier .cart-columns{padding:5px 9px;grid-template-columns:minmax(0,1fr) 96px 76px;gap:5px}\n.cashier .orderline{grid-template-columns:minmax(0,1fr) 96px 76px;gap:5px;min-height:48px;padding:5px 0}\n.cashier .cart-foot{padding:6px 9px;gap:3px}\n.cashier .qty button{width:32px;height:34px}\n.cashier .orderline .amount{font-size:12px}\n.cashier .actions button{font-size:12px;min-height:40px}\n.cashier .workspace.cartopen .cart{min-height:0}\n.cashier .workspace.cartopen .cart-items{flex:1}\n.cashier .vegfilter{font-size:11px}\n.cashier .menutop input{min-height:40px}\n.cashier .menutop .search .ico{top:10px}\n.cashier .cartmeta small{font-size:11px}\n.cashier .customer strong{font-size:12px}\n}\n\n\n.kitchen-host .main{padding:0!important;gap:0!important}\n.take-dialog{width:min(100%,640px);display:flex;flex-direction:column;overflow:hidden;max-height:92dvh;padding:18px 20px 0}\n.take-meta{font-size:13px;color:var(--muted);margin:4px 0 14px}\n.take-search{display:grid;gap:8px;flex-shrink:0}\n.take-search input{width:100%}\n.take-col{display:flex;justify-content:space-between;color:var(--muted);font-size:11px;font-weight:600;padding:0 6px 6px;border-bottom:1px solid var(--line)}\n.take-list{overflow:auto;min-height:80px;flex:1;max-height:50vh;overscroll-behavior:contain}\n.take-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid var(--line)}\n.take-row strong{font-size:14px}\n.take-row small{display:block;margin-top:3px}\n.take-row input{width:62px;text-align:center;padding:5px;min-height:36px}\n.take-row .qty button{width:32px;height:36px;min-height:36px}\n.take-footer{padding:10px 0 14px;display:grid;gap:8px;background:white;flex-shrink:0}\n.take-footer label{font-size:12px}\n.take-footer input{min-height:36px}\n.take-actions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}\n.take-actions button{white-space:normal;padding:7px 5px;font-size:12px;min-height:40px}\n.cash-quick{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}\n.cash-quick button{flex:1;min-height:38px;color:var(--brand);font-weight:650;padding:6px}\n.cash-summary{background:#f3f6fa;border:1px solid var(--line);border-radius:8px;padding:12px;display:grid;gap:9px;margin-top:12px}\n.cash-summary #change{font-size:19px;color:var(--brand)}\n.cash-ok{color:var(--green);font-weight:600}\n.cash-summary .error{font-weight:600}\n#cash{font-size:22px;text-align:right;font-weight:650;min-height:50px}\n@media(max-width:600px){.take-dialog{padding:14px 12px 0}\n.take-actions{grid-template-columns:repeat(2,minmax(0,1fr))}\n.take-list{max-height:44vh}\n.take-row input{width:48px}\n.take-row strong{font-size:13px}\n.take-row .qty button{width:30px}\n.cash-quick button{flex-basis:42%}\n}\n\n\n/* Cashier payment shortcuts and keyboard focus */\n.product:focus-visible,.tabletile:focus-visible{outline:2px solid #193a6a;outline-offset:-3px;box-shadow:0 0 0 2px #dbe6f5}\n.product:focus-visible .add{background:#193a6a;color:#fff}\nbutton:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #315e9a;outline-offset:2px}\n.product:focus-visible,.tabletile:focus-visible{outline-offset:-3px}\n\n/* Compact, touch-friendly order actions; payment methods appear in the payment dialog. */\n.cashier .billing-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}\n\n.cashier .billing-actions button{min-width:0;min-height:44px;white-space:normal;padding:7px 8px;font-weight:650}\n\n.billing-actions .kot-action{background:#f3f5f8;border-color:#e1e6ed;color:#193a6a}\n\n.billing-actions .kot-action:disabled{opacity:.48;cursor:not-allowed}\n\n@media(max-width:480px){.cashier .billing-actions{gap:5px}\n.cashier .billing-actions button{font-size:12px;padding:6px 4px;min-height:44px}\n.cashier .billing-actions .ico{width:14px;height:14px}\n}\n\n\n:host{display:block;height:100dvh;min-height:0;width:100%;container:billing / inline-size;color-scheme:light;font:14px/1.45 'Segoe UI',Arial,sans-serif;color:var(--ink);background:#fff}\n.cashier{height:100%;min-width:0;min-height:0;display:flex}.main{width:100%}.header{flex-shrink:0;flex-wrap:wrap}.header-actions{min-width:0}.orderbar .modes{min-width:0}.row>*{min-width:0}.vegfilter{flex-shrink:0}.vegfilter input{flex-shrink:0}.pname,.name,.customer strong{overflow-wrap:anywhere}.carttools{flex-wrap:wrap}.subtotals{flex-wrap:wrap}.tabs button{max-width:none}.product .photo{pointer-events:none}.diet-egg{color:#a25b18;border-color:#a25b18}.diet-vegan{color:#237650;border-color:#237650}.location{width:auto;max-width:160px;min-height:38px;font-size:12px;padding:6px}.receipt-table-wrap{overflow:auto;max-width:100%}.receipt-table{min-width:280px}.billpaper{overflow-wrap:anywhere}.billpaper .stack .row{flex-wrap:wrap}.billpaper .stack .row strong{margin-left:auto}.note-preview{font-size:11px;overflow-wrap:anywhere}.orderline .qty.locked{font-size:12px}.methods{grid-template-columns:repeat(4,minmax(0,1fr))}.methods button{min-width:0}.dialog-shell{border:0;padding:0;background:transparent;color:var(--ink);width:min(500px,calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:94dvh;overflow:visible}.dialog-shell::backdrop{background:#182d4c73}.dialog-shell .dialog{width:100%;max-height:94dvh}.dialog .actions{flex-wrap:wrap}.dialog .row.spread{gap:10px;flex-wrap:wrap}.dialog .row.spread strong{margin-left:auto}.dialog form{min-width:0}.dialog textarea{resize:vertical}.dialog h2{font-size:18px}.combo-card .pname{min-height:20px}.total strong{overflow-wrap:anywhere;min-width:0}.table-select{display:grid;gap:8px}.table-select button{text-align:left}.link{white-space:normal}.screen-reader{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.cashier .list .photo{width:82px;height:72px;aspect-ratio:auto}\n@container billing (max-width:740px){.cashier .main{padding:9px 9px 8px;gap:6px}.cashier h1{font-size:22px}.cashier .header-actions button{min-height:38px;font-size:12px;padding:6px 9px}.header-actions .wide{display:none}.orderbar{flex-direction:column;gap:4px;align-items:stretch}.orderbar .modes,.orderbar .tabs{flex:0 0 auto}.orderbar .modes button,.orderbar .tabs button{min-height:35px;padding:5px 8px;font-size:12px}.cashier .workspace{display:flex;flex-direction:column;position:relative;padding-bottom:48px}.menu{flex:1}.cart{display:none}.workspace.cartopen .menu{display:none}.workspace.cartopen .cart{display:flex;flex:1;min-height:0}.workspace.cartopen .cart-items{flex:1}.mobilebar{display:flex;position:absolute;bottom:0;left:0;right:0;z-index:3}.mobilebar button{width:100%;display:flex;justify-content:space-between;align-items:center;min-height:44px;padding:6px 11px}.cashier .menutop{padding:7px;gap:6px}.cashier .menu-scroll{padding:7px}.cashier .products{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.cashier .products.list{grid-template-columns:1fr}.cashier .cart-head{padding:7px 9px}.cashier .cart-items{padding:0 9px}.cashier .cart-columns,.cashier .orderline{grid-template-columns:minmax(0,1fr) 96px 76px;gap:5px}.cashier .cart-columns{padding:5px 9px}.cashier .orderline{min-height:48px;padding:5px 0}.cashier .cart-foot{padding:6px 9px;gap:3px}.cashier .qty button{width:32px;height:34px}.cashier .orderline .amount{font-size:12px}.cashier .actions button{font-size:12px;min-height:40px}.cashier .vegfilter{font-size:11px}.cashier .menutop input{min-height:40px}.cashier .menutop .search .ico{top:10px}.cashier .cartmeta small{font-size:11px}.cashier .customer strong{font-size:12px}.billlayout{grid-template-columns:1fr}.menutop>.row{flex-wrap:wrap}.menutop .search{flex-basis:180px}.pbody{padding:7px 9px}.header-actions .navlaunch{display:inline-flex}}\n@container billing (max-width:360px){.cashier .cart-columns,.cashier .orderline{grid-template-columns:minmax(0,1fr) 91px 66px;gap:4px}.cashier .qty button{width:29px;min-width:29px}.header-actions .location{max-width:120px}.cashier .orderbar .modes button{font-size:11px;padding-inline:3px}.cashier .header-actions{flex-wrap:wrap}.cashier .subtotals{gap:2px}.cashier .billing-actions{gap:4px}.cashier .billing-actions button{font-size:11px;padding-inline:3px}}\n\n:host{min-height:520px}\n\n.cashier .orderline .amount{white-space:normal;overflow-wrap:anywhere}.cashier .qty span{max-width:26px;overflow-wrap:anywhere}.add{height:auto;min-height:29px;overflow-wrap:anywhere}\n\n.quick-billing .billing-actions{grid-template-columns:minmax(0,1fr)}\n.quick-payment-actions{display:flex;flex-wrap:wrap;gap:8px;width:100%}\n.quick-payment-actions button{flex:1 1 120px;min-height:44px;white-space:normal}\n.price-edit{position:relative;display:block}\n.price-edit span{position:absolute;left:6px;top:50%;transform:translateY(-50%);pointer-events:none;color:var(--muted)}\n.price-edit input{min-width:0;min-height:36px;padding:4px 5px 4px 17px;text-align:right;font:inherit;font-variant-numeric:tabular-nums}\n.price-edit input[aria-invalid=true]{border-color:#a92c36}\n.amount [data-line-amount]{display:block;margin-top:3px}\n.cart-foot [hidden]{display:none}\n" + `
:host([data-quick-billing]) { min-height: 0; }
.billpaper [data-upi-qr] svg { display: block; width: min(216px,100%); height: auto; margin: 4px auto 0; }
#checkout-upi { margin: 0; }
#checkout-upi summary { cursor: pointer; color: var(--brand); font-weight: 650; }
.quick-header-controls { display: contents; }
.quick-billing .header > .grow { flex: 1 0 auto; }
.quick-billing .quick-back { min-width: 44px; flex: none; }
.quick-billing .cart {
  --order-columns: minmax(0, 1fr) 92px minmax(58px, 17%) minmax(66px, 19%);
}
.quick-billing :is(.cart-columns, .orderline) {
  grid-template-columns: var(--order-columns);
  gap: 6px;
}
.quick-billing .cart-items,
.quick-billing .cart-columns { scrollbar-gutter: stable; }
.quick-billing .cart-columns { overflow: hidden; }
.quick-billing .cart-columns span:nth-child(3),
.quick-billing .orderline .rate { text-align: right; }
.quick-billing .orderline .name { overflow-wrap: anywhere; }
.quick-billing .orderline .rate { min-width: 0; }
.quick-billing .orderline .amount {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.quick-billing .list .quick-list-body {
  grid-template-columns: minmax(0, 1fr) 32px;
  gap: 8px;
}
.quick-list-details { display: grid; gap: 3px; min-width: 0; }
.quick-list-price { flex-wrap: wrap; gap: 2px 8px; }
.quick-list-body .add { justify-self: end; width: 32px; }
.payment-rows {
  display: grid;
  gap: 6px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.quick-payment-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 650; }
.quick-payment-heading button { min-height: 40px; padding: 6px 10px; }
.quick-payment-heading button[aria-pressed="true"] { border-color: var(--brand); background: var(--soft); color: var(--brand); }
.payment-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 4px 6px 4px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.payment-row:focus-within { border-color: #a8bcd7; }
.payment-choice,
.payment-entry { display: flex; align-items: center; gap: 8px; min-width: 0; }
.payment-choice { cursor: pointer; min-height: 38px; }
.payment-entry { position: relative; }
.payment-entry span { position: absolute; inset-inline-start: 8px; color: var(--muted); pointer-events: none; }
.payment-entry input {
  min-width: 0;
  min-height: 38px;
  padding: 4px 8px 4px 23px;
  text-align: right;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.payment-feedback { color: var(--muted); }
.payment-feedback.error { color: #a92c36; }
.quick-credit-fields small { display: block; margin-top: 6px; color: var(--muted); }
.quick-credit-fields .credit-override{display:flex;flex-direction:row;align-items:flex-start;gap:8px;margin-top:9px;font-size:12px;line-height:1.35;color:var(--ink)}
.quick-credit-fields .credit-override[hidden]{display:none}
.credit-override input{width:18px;min-width:18px;height:18px;min-height:18px;margin:0;accent-color:var(--brand)}

.quick-checkout .dialog {
  display: flex;
  flex-direction: column;
  max-height: inherit;
  overflow: hidden;
  padding: 0;
}
.quick-checkout .dialog-heading {
  flex: none;
  flex-wrap: nowrap;
  border-bottom: 1px solid var(--line);
  padding: 12px 16px;
}
.quick-checkout .dialog-heading .close { flex: none; padding: 8px; }
.quick-checkout .dialog form { min-height: 0; gap: 0; margin: 0; }
.quick-checkout .checkout-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scroll-padding-block: 8px;
  padding: 14px 16px;
}
.quick-checkout .checkout-body > * { flex: none; }
.quick-checkout #billing-error:empty { display: none; }
.quick-checkout .checkout-footer {
  flex: none;
  border-top: 1px solid var(--line);
  background: #fff;
  padding: 10px 16px;
}
.quick-payment-actions .whatsapp-action {
  background: #e0f3e8;
  border-color: #b9deca;
  color: #185c3b;
}
.quick-payment-actions .whatsapp-action:hover:not(:disabled) {
  background: #cdebd9;
  border-color: #9dccb0;
}

@container billing (max-width:740px) {
  .quick-billing .main { padding: 8px 10px; gap: 8px; }
  .quick-billing .quick-order-header {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    gap: 6px 10px;
  }
  .quick-billing .quick-order-header .header-actions { display: contents; }
  .quick-billing .quick-order-header .navlaunch { min-width: 44px; min-height: 44px; }
  .quick-header-controls {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
  .quick-billing .quick-header-controls button {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 4px;
    min-width: 0;
    min-height: 44px;
    padding: 6px 4px;
    font-size: 12px;
    line-height: 1.2;
  }
  .quick-header-controls .ico { width: 15px; height: 15px; }
  .quick-billing .orderbar:has(.tabs:empty) { display: none; }
  .quick-billing .workspace { padding-bottom: 0; gap: 8px; }
  .quick-billing .cart .billing-actions { display: none; }
  .quick-billing .mobilebar {
    position: static;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    flex: none;
    gap: 8px;
    padding-bottom: max(6px, env(safe-area-inset-bottom, 0px));
  }
  .quick-billing .mobilebar button {
    width: 100%;
    min-width: 0;
    min-height: 56px;
    justify-content: center;
    gap: 2px;
    padding: 7px 8px;
    font-size: 12px;
    line-height: 1.25;
    text-align: center;
    white-space: normal;
  }
  .quick-billing .quick-cart-toggle:has(small), .quick-billing .quick-complete { flex-direction: column; }
  .quick-billing .quick-cart-toggle:has(.ico) { gap: 5px; }
  .quick-billing .quick-cart-toggle .ico { width: 15px; height: 15px; }
  .quick-billing .quick-cart-toggle small { font-size: 11px; }
  .quick-billing .quick-complete strong { font-size: 15px; font-variant-numeric: tabular-nums; }
  .quick-billing .menutop > .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    gap: 6px;
  }
  .quick-billing .menutop button, .quick-billing .menutop input[type=search] { min-height: 44px; }
  .quick-billing .menutop > .row > button { padding: 6px 9px; font-size: 12px; }
  .quick-billing .search .ico { width: 16px; height: 16px; left: 8px; top: 14px; }
  .quick-billing .search input { padding: 7px 6px 7px 28px; font-size: 13px; }
  .quick-billing .vegfilter { gap: 4px; white-space: nowrap; }
  .quick-billing .cats button { min-height: 36px; padding: 6px 9px; font-size: 12px; }
  .quick-billing .products:not(.list) .photo { aspect-ratio: 2.2; }
  .quick-billing .products:not(.list) .pbody { padding: 7px 8px; gap: 4px; }
  .quick-billing .products:not(.list) .pname { min-height: 2.5em; font-size: 13px; line-height: 1.25; }
  .quick-billing .products:not(.list) .pbody > .row:nth-last-child(2) { margin-top: auto; }
  .quick-billing .products:not(.list) .price { font-size: 14px; }
  .quick-billing .products:not(.list) .add { width: 26px; min-height: 26px; font-size: 17px; }
  .quick-billing .list .product .photo { width: clamp(52px, 20vw, 76px); height: 70px; flex: none; }
  .quick-billing .list .quick-list-body { padding: 6px 7px; }
  .quick-billing .list .quick-list-details { gap: 2px; }
  .quick-billing .list .quick-list-body .pname { min-height: 0; line-height: 1.25; }
  .quick-billing .list .quick-list-price .price { font-size: 13px; }
  .quick-billing .cart {
    --order-columns: minmax(0, 1fr) 82px minmax(54px, 17%) minmax(62px, 19%);
  }
  .quick-billing :is(.cart-columns, .orderline) { gap: 5px; }
  .quick-billing .orderline .qty button { width: 28px; min-width: 28px; height: 36px; }
}

@media (max-width:740px) {
  .dialog-shell.quick-checkout {
    width: min(460px, calc(100vw - 16px));
    max-width: calc(100vw - 16px);
    max-height: calc(100dvh - 16px);
  }
  .quick-checkout .dialog-heading { padding: 8px 12px; }
  .quick-checkout .dialog-heading h2 { font-size: 17px; }
  .quick-checkout .dialog-heading .close { min-width: 44px; min-height: 44px; }
  .quick-checkout .checkout-body { padding: 10px 12px; font-size: 13px; }
  .quick-checkout .checkout-footer { padding: 8px 12px; }
  .quick-checkout .total { padding: 8px 10px; }
  .quick-checkout .total strong { font-size: 21px; }
  .quick-checkout .quick-payment-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .quick-checkout .quick-payment-actions button { min-width: 0; min-height: 44px; padding: 6px 4px; font-size: 12px; }
  .quick-checkout .whatsapp-action { grid-column: 1 / -1; }
}
@container billing (max-width:300px) {
  .quick-billing .menutop > .row { grid-template-columns: auto 1fr; }
  .quick-billing .menutop .search { grid-column: 1 / -1; }
}
@media (max-height:550px) {
  @container billing (max-width:740px) {
    .quick-billing .main:has([data-price]:focus) > :is(.header, .orderbar),
    .quick-billing .cart:has([data-price]:focus) :is(.cart-head, .cart-foot) {
      display: none;
    }
  }
}
.quick-billing .pname,
.quick-billing .orderline .name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.quick-billing .catalog-item { position: relative; min-width: 0; }
.quick-billing .catalog-item > .product { width: 100%; height: 100%; }
.quick-billing .catalog-remove { position: absolute; right: 38px; bottom: 34px; z-index: 2; width: 27px; height: 27px; min-height: 27px; border-radius: 7px; font-size: 17px; padding: 0; }
@container billing (max-width:740px) {
  .quick-billing .catalog-remove { right: 49px; bottom: 29px; width: 34px; height: 34px; min-height: 34px !important; }
}
.quick-billing .products.list .quick-list-body { grid-template-columns: minmax(0, 1fr) 76px; padding-right: 8px; }
.quick-billing .products.list .add { width: 34px; height: 34px; min-height: 34px; line-height: 1; }
.quick-billing .products.list .catalog-remove { top: 50%; bottom: auto; right: 49px; transform: translateY(-50%); display: grid; place-items: center; width: 34px; height: 34px; min-height: 34px; line-height: 1; }
.quick-billing .pname { font-family: 'Inter', 'Segoe UI', Arial, sans-serif; font-weight: 640; letter-spacing: -.012em; }

/* Measure the scrollable catalogue so the grid can show three rows. */
.quick-billing .menu-scroll:has(.products:not(.list)) { container-type: size; padding: 7px; }
.quick-billing .menu-scroll .products:not(.list) {
  gap: 6px;
  grid-auto-rows: max(110px, calc((100cqh - 12px) / 3));
}
.quick-billing .menu-scroll .products:not(.list) .product .photo {
  flex: none;
  height: clamp(20px, calc((100cqh - 280px) / 3), 120px);
  aspect-ratio: auto;
}
.quick-billing .menu-scroll .products:not(.list) .product .pbody { padding: 4px 6px; gap: 2px; min-height: 0; }
.quick-billing .menu-scroll .products:not(.list) .product .pname {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  min-height: 2.4em;
  max-height: 2.4em;
  font-size: 12px;
  line-height: 1.2;
}
.quick-billing .menu-scroll .products:not(.list) .product .row { flex-wrap: nowrap; gap: 3px; }
.quick-billing .menu-scroll .products:not(.list) .product .pbody > .row:nth-last-child(2) { margin-top: auto; }
.quick-billing .menu-scroll .products:not(.list) .product .code,
.quick-billing .menu-scroll .products:not(.list) .product .stock { font-size: 10px; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.quick-billing .menu-scroll .products:not(.list) .product .price { font-size: 12px; overflow-wrap: anywhere; }
.quick-billing .menu-scroll .products:not(.list) .product .add { flex: none; width: 20px; height: 20px; min-height: 20px; font-size: 13px; }
.quick-billing .menu-scroll .products:not(.list) .catalog-remove {
  top: 3px; right: 3px; bottom: auto;
  width: 26px; height: 26px; min-height: 26px !important;
}
@container billing (max-width:600px) {
  .quick-billing .menu-scroll .products:not(.list) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
`;
