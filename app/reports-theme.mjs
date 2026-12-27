export default `
:host{--ink:#18263b;--muted:#657184;--line:#e2e6ed;--brand:#193a6a;--paper:#fff;--side:#f4f6f9;--green:#237650;--amber:#9a571f;--blue:#315e9a;--purple:#7751a3}*{box-sizing:border-box}:host{margin:0;font:14px/1.5 'Segoe UI',Arial,sans-serif;color:var(--ink);background:white}button,input,select,textarea{font:inherit}button{cursor:pointer}button:disabled{opacity:.45;cursor:not-allowed}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #193a6a;outline-offset:2px}button{background:white;border:1px solid var(--line);border-radius:7px;color:var(--ink);padding:9px 13px;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-weight:600;white-space:nowrap}button:hover:not(:disabled){background:#f4f7fb;border-color:#b9c8dc}button.primary{background:#193a6a;border-color:#193a6a;color:white}button.primary:hover:not(:disabled){background:#142e55;border-color:#142e55}button.primary:focus-visible{outline-color:#193a6a}button.ghost{border:0;background:transparent}button.danger{color:#b64040}svg{width:18px;height:18px;flex-shrink:0;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.dot{width:8px;height:8px;display:inline-block;border-radius:50%;background:currentColor;flex-shrink:0}.main{flex:1;min-width:0;padding:28px 32px 45px;max-width:1800px;margin:0 auto}.header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:24px}.crumb{font-size:12px;color:var(--muted);margin-bottom:5px}h1{font-size:29px;line-height:1.25;margin:0;font-weight:700;letter-spacing:-.7px}h2{font-size:17px;margin:0;font-weight:650}h3{font-size:15px;margin:0}p{margin:0}.sub{color:var(--muted);margin-top:5px}.header-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;align-items:center;padding-top:20px}
:host{--muted:#64748b;--line:#dfe5ed}:host{font-size:13px}.main{padding:26px 30px 36px;max-width:1900px}.header{margin-bottom:20px;align-items:center}.header-actions{padding:0}.header h1{font-size:29px}.sub{font-size:13px}.header-right{text-align:right}.register-label{display:inline-flex;gap:6px;color:#54657a;font-size:11px;margin-bottom:7px;align-items:center}.toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:17px}.filters,.quick,.right,.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.quick{gap:3px;background:#f4f6f9;padding:3px;border-radius:8px}.quick button{border:0;background:transparent;padding:7px 11px;font-size:12px}.quick button.active{background:white;color:var(--brand);box-shadow:0 1px 4px #193a6a18}.field{display:flex;gap:6px;align-items:center;color:var(--muted);font-size:12px}input,select{border:1px solid var(--line);border-radius:7px;padding:8px 10px;background:white;color:var(--ink);min-width:0}button{padding:8px 12px;font-size:13px}.period{font-size:12px;color:var(--muted);margin-bottom:7px}.period:empty{display:none}.metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));border:1px solid var(--line);border-radius:10px;overflow:hidden;margin-bottom:20px}.metric{padding:15px 17px;border-right:1px solid var(--line);min-width:0}.metric:last-child{border:0}.metric:first-child{background:#f5f7fb;box-shadow:inset 0 -3px var(--brand)}.metric .label{color:var(--muted);display:flex;align-items:center;gap:6px;font-size:12px}.metric strong{display:block;font-size:25px;letter-spacing:-.7px;line-height:1.5}.hint,.muted{color:var(--muted);font-size:12px}.tabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin-bottom:16px;padding-bottom:9px}.tabs button{border:0;color:var(--muted);background:white;padding:9px 13px}.tabs button.active{background:#e5ebf5;color:var(--brand);font-weight:700}.panel{border:1px solid var(--line);border-radius:10px;background:white;min-width:0;overflow:hidden}.panelhead{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:15px 18px;flex-wrap:wrap}.panelhead h2{font-size:15px}.panelhead p{font-size:12px;color:var(--muted);margin-top:3px}.panelbody{padding:0 18px 16px}.overviewgrid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:14px;margin-bottom:14px}.stack{display:grid;gap:14px}.two{display:grid;grid-template-columns:1fr 1fr;gap:14px}.link{color:var(--brand);background:transparent;border:0;font-size:12px;padding:5px 0}.link:hover{background:transparent!important;text-decoration:underline}.tablewrap{overflow:auto}table{border-collapse:collapse;width:100%;font-size:12px;white-space:nowrap;text-align:left}th{background:#f4f6f9;color:#526479;font-weight:650;padding:10px 15px;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}td{padding:11px 15px;border-bottom:1px solid #edf0f4}tbody tr:last-child td{border-bottom:0}tbody tr:hover{background:#fafbfd}td.num,th.num{text-align:right}.tag{display:inline-flex;gap:5px;align-items:center;padding:3px 7px;border-radius:5px;font-size:11px;font-weight:600;background:#eff2f6;color:#516277}.green{color:#237650;background:#e8f4ec}.blue{color:#315e9a;background:#eaf1fc}.amber{color:#9a571f;background:#fff1e3}.red{color:#b23e3e;background:#fcecec}.teal{color:#237b7c;background:#e6f4f3}.empty{text-align:center;padding:30px;color:var(--muted)}.bignum{font-size:23px;font-weight:700;letter-spacing:-.5px}.paychart{display:flex;align-items:center;gap:18px;margin:4px 0 16px}.donut{width:116px;height:116px;border-radius:50%;display:grid;place-items:center;flex-shrink:0}.donut>div{background:white;width:84px;height:84px;border-radius:50%;display:grid;place-content:center;text-align:center}.donut strong{font-size:17px}.donut small{font-size:10px;color:var(--muted)}.paylist{flex:1;min-width:0}.payrow{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid #edf0f4}.payrow:last-child{border:0}.payname{display:flex;align-items:center;gap:7px}.chart{height:178px;display:flex;align-items:stretch;gap:7px;border-bottom:1px solid var(--line);padding-top:10px}.chartcol{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:5px}.chartcol .column{width:65%;max-width:45px;background:#769bc8;border-radius:4px 4px 0 0;min-height:2px;cursor:default}.chartcol .column:hover{background:#193a6a}.chartcol small{font-size:10px;white-space:nowrap;color:var(--muted)}.chartlabel{font-size:10px;color:var(--muted)}.chartsummary{display:flex;justify-content:space-between;align-items:center;margin-bottom:2px}.summaryline{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #edf0f4}.summaryline:last-child{border-bottom:0}.summaryline.total{font-weight:700;border-top:1px solid var(--line);margin-top:4px;padding-top:12px}.callout{background:#f5f7fb;border:1px solid var(--line);border-radius:8px;padding:12px 14px;color:var(--muted);font-size:12px;margin:0 0 14px}.mini{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}.mini>div{border:1px solid var(--line);border-radius:8px;padding:13px}.mini strong{display:block;font-size:20px;margin:3px 0}.panel .mini{margin:0}.foot{font-size:11px;color:var(--muted);padding-top:15px}.overlay{position:fixed;inset:0;background:#18263b55;display:flex;align-items:center;justify-content:center;z-index:10;padding:18px}.overlay[hidden]{display:none}.modal{background:white;border-radius:12px;width:min(620px,100%);max-height:90vh;overflow:auto;box-shadow:0 18px 60px #18263b35}.modalhead,.modalfoot{padding:16px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--line)}.modalfoot{border-bottom:0;border-top:1px solid var(--line);justify-content:flex-end}.modalbody{padding:18px 20px}.formgrid{display:grid;gap:12px}.formgrid label{display:grid;gap:5px;font-weight:600}.formgrid input{width:100%}.toast{position:fixed;right:22px;bottom:22px;background:#193a6a;color:white;border-radius:8px;padding:12px 18px;z-index:20}.toast[hidden]{display:none}.mobiletoggle{display:none}.error{color:#b23e3e;font-size:12px}.nowrap{white-space:nowrap}.printonly{display:none}@media(max-width:1150px){.main{padding:22px}.metrics{grid-template-columns:repeat(5,1fr)}.metric{padding:12px}.metric strong{font-size:21px}.paychart{gap:10px}.donut{width:90px;height:90px}.donut>div{width:64px;height:64px}.donut strong{font-size:13px}}@media(max-width:900px){.overviewgrid,.two{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(3,1fr)}.metric{border-bottom:1px solid var(--line)}.header{align-items:flex-start}.header-actions{justify-content:flex-end}.header-right{max-width:50%}}@media(max-width:600px){.main{padding:14px 10px}.header{flex-direction:column}.header-right{max-width:100%;text-align:left}.header-actions{justify-content:flex-start}.metrics{grid-template-columns:repeat(2,1fr)}.mini{grid-template-columns:1fr}.field input{width:126px}.tabs{gap:1px}.tabs button{padding:7px 8px}.chartcol small{font-size:8px}.panelhead{padding:12px}.panelbody{padding:0 12px 12px}}@media print{.side,.header-actions,.toolbar,.tabs,.foot,.link,.no-print,.overlay,.toast{display:none!important}.main{padding:0;max-width:none}.printonly{display:block}.panel,.metric{break-inside:avoid}.overviewgrid,.two{grid-template-columns:1fr 1fr}:host{font-size:11px}.metrics{grid-template-columns:repeat(5,1fr)}.header{margin-bottom:12px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}

/* Sales comparison: discrete points on a common amount scale, no progress bars. */
/* Standard vertical column charts */
.sales-columns{padding:8px 0 2px;min-width:0;--axis-width:65px}
.sales-columns-scroll{overflow-x:auto;padding:22px 0 0}
.sales-columns-inner{min-width:310px}
.sales-columns-plot{display:grid;grid-template-columns:var(--axis-width) minmax(0,1fr);height:190px}
.sales-yaxis{position:relative;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.sales-yaxis span{position:absolute;right:9px;transform:translateY(50%);white-space:nowrap}
.sales-plot{position:relative;border-left:1px solid #d6dee9}
.sales-gridline{position:absolute;left:0;right:0;border-top:1px solid #e7ecf2;pointer-events:none}
.sales-gridline.zero{border-color:#b6c3d3}
.sales-bars{position:absolute;inset:0;display:grid;grid-template-columns:repeat(var(--count),minmax(0,1fr))}
.sales-bar-slot{position:relative;min-width:0}
.sales-bar{position:absolute;left:50%;transform:translateX(-50%);width:52%;max-width:62px;background:var(--bar-color);border-radius:4px 4px 0 0;transition:filter .15s;outline-offset:3px}
.sales-bar.negative{border-radius:0 0 4px 4px}.sales-bar:hover,.sales-bar:focus-visible{filter:brightness(.88);outline:2px solid #193a6a;z-index:2}
.sales-bar-value{position:absolute;left:0;right:0;text-align:center;font-size:11px;font-weight:650;white-space:nowrap;font-variant-numeric:tabular-nums;pointer-events:none;color:#243b59}
.sales-labels{display:grid;grid-template-columns:repeat(var(--count),minmax(0,1fr));margin-left:var(--axis-width);padding-top:9px;gap:0}
.sales-label{text-align:center;min-width:0;padding:0 3px;font-size:11px;line-height:1.35;overflow-wrap:anywhere;color:#243b59;font-weight:600}
.sales-label small{display:block;font-weight:400;color:var(--muted);font-size:10px;margin-top:4px}
.sales-axis-title{font-size:11px;color:var(--muted);margin:0 0 5px}
@media(max-width:600px){.sales-columns{--axis-width:52px}.sales-columns-inner{min-width:280px}.sales-columns-plot{height:170px}.sales-bar-value,.sales-yaxis{font-size:10px}.sales-label{font-size:10px}}

:host{display:block;min-width:0;container-type:inline-size}.main{width:100%}[hidden]{display:none!important}
.metric strong,.bignum,.mini strong{overflow-wrap:anywhere}.panelhead>div,.modalhead>div{min-width:0}.panelhead h2,.modalhead h2,.summaryline>span,.payname{overflow-wrap:anywhere}
.tablewrap,.sales-columns-scroll{overscroll-behavior-inline:contain}.tablewrap:focus-visible,.sales-columns-scroll:focus-visible{outline:2px solid #193a6a;outline-offset:-2px}
.tablewrap small{display:block;font-size:10px;color:var(--muted)}.tag.purple{color:#7751a3;background:#f1eafa}.summaryline .error{font-size:inherit}.negative-note{margin:0 0 12px}
.panelbody input[type=search]{width:220px;max-width:100%}.modal{display:flex;flex-direction:column;max-height:90dvh;overflow:hidden}.modalbody{min-height:0;overflow:auto;overscroll-behavior:contain}.modalhead,.modalfoot{flex-shrink:0;flex-wrap:wrap}.modalhead{flex-wrap:nowrap}.modalhead button{flex-shrink:0}.modalhead p{margin-top:3px}.modalfoot{justify-content:flex-end}
.formgrid label{font-size:12px}.formgrid input{font-weight:400}.overlay{height:100dvh}.toast{max-width:calc(100vw - 32px)}.summaryline strong{text-align:right;min-width:0;overflow-wrap:anywhere}.summaryline>span{min-width:0}
@container(max-width:1150px){.main{padding:22px}.metric{padding:12px}.metric strong{font-size:21px}.paychart{gap:10px}.donut{width:90px;height:90px}.donut>div{width:64px;height:64px}.donut strong{font-size:13px}}
@container(max-width:900px){.overviewgrid,.two{grid-template-columns:minmax(0,1fr)}.metrics{grid-template-columns:repeat(3,minmax(0,1fr))}.metric{border-bottom:1px solid var(--line)}.metric:nth-child(3){border-right:0}.header{align-items:flex-start}.header-actions{justify-content:flex-end}.header-right{max-width:50%}}
@container(max-width:600px){.main{padding:14px 10px}.header{flex-direction:column}.header-right{max-width:100%;text-align:left}.header-actions{justify-content:flex-start}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.metric:nth-child(3){border-right:1px solid var(--line)}.metric:nth-child(even){border-right:0}.mini{grid-template-columns:minmax(0,1fr)}.field input{width:126px}.tabs{gap:1px}.tabs button{padding:7px 8px}.panelhead{padding:12px}.panelbody{padding:0 12px 12px}.sales-columns{--axis-width:52px}.sales-columns-inner{min-width:280px}.sales-columns-plot{height:170px}.sales-bar-value,.sales-yaxis{font-size:10px}.sales-label{font-size:10px}.filters,.toolbar>.right{width:100%}.toolbar>.right{display:grid;grid-template-columns:minmax(0,1fr) auto}.right select{width:100%}.panelbody input[type=search]{width:100%}}
@container(max-width:370px){.paychart{flex-direction:column;align-items:stretch}.donut{align-self:center}.paylist{width:100%}.metrics{grid-template-columns:minmax(0,1fr)}.metric{border-right:0!important}.header-actions{gap:6px}.header-actions button{padding:8px 10px}.quick{width:100%;gap:0;justify-content:space-between}.quick button{padding:7px 8px}.filters{gap:8px}.tabs button{white-space:normal;text-align:left}.panelhead .link{width:100%;text-align:left}.summaryline{gap:6px}}
@media(max-width:420px){.overlay{padding:10px}.modalhead,.modalfoot{padding:14px}.modalbody{padding:14px}.modal{max-height:94dvh}}

.payrow strong{min-width:0;overflow-wrap:anywhere;text-align:right}.trend-scroll{max-width:100%;overflow-x:auto;overscroll-behavior-inline:contain}.chartsummary{gap:8px}.trend-scroll:focus-visible{outline:2px solid #193a6a;outline-offset:2px}
@container(max-width:600px){.trend-scroll .chart{min-width:480px}}

@container(max-width:600px) {
  .quick-reports.main { padding: 12px 10px 18px; }
  .quick-reports .header {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    margin-bottom: 12px;
  }
  .quick-reports .header h1 { font-size: 24px; }
  .quick-reports .header-right { max-width: none; }
  .quick-reports .register-label { margin-bottom: 6px; }
  .quick-reports .header-actions, .quick-reports .filters {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .quick-reports .header-actions button { min-height: 44px; padding: 6px; }
  .quick-reports .toolbar { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; margin-bottom: 12px; }
  .quick-reports .quick {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    width: 100%;
    gap: 3px;
  }
  .quick-reports .quick button {
    min-width: 0;
    min-height: 40px;
    padding: 5px 3px;
    font-size: 11px;
    line-height: 1.2;
    white-space: normal;
  }
  .quick-reports .filters .field {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 3px;
  }
  .quick-reports .field input { width: 100%; max-width: 100%; padding: 6px 7px; }
  .quick-reports .filters input, .quick-reports .toolbar .right > * { min-height: 44px; }
  .quick-reports .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 14px; }
  .quick-reports .metric { padding: 10px; border-right: 0!important; }
  .quick-reports .metric:nth-child(odd):not(:last-child) { box-shadow: inset -1px 0 var(--line); }
  .quick-reports .metric:first-child { box-shadow: inset -1px 0 var(--line), inset 0 -3px var(--brand); }
  .quick-reports .metric:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .quick-reports .metric strong { font-size: 20px; }
}
@container(max-width:600px) {
  .quick-reports .header-actions { grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr) 44px; }
  .quick-reports .header-actions button { white-space: nowrap; font-size: 12px; }
}
.product-report-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.product-report-controls .product-report-modes{gap:4px}
.report-amount-bars{display:grid;gap:12px}
.report-amount-bars .summaryline{padding:0 0 5px;border:0}
.report-amount-bars small{color:var(--muted);font-size:11px;margin-inline-start:4px}
.report-bar-track{height:5px;background:#edf1f5;border-radius:4px;overflow:hidden}
.report-bar-track i{display:block;height:100%;background:#7595b5;border-radius:inherit}
.insight-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 14px}
.insight-kpis>div{min-width:0;padding:13px 15px;background:#fff;border:1px solid var(--line);border-radius:10px}
.insight-kpis>div:first-child{background:#f2f6fa}
.insight-kpis dt,.insight-kpis small{color:var(--muted);font-size:11px}
.insight-kpis dd{margin:5px 0;font-size:clamp(17px,2.6cqw,25px);font-weight:720;color:var(--ink);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.insight-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:0 0 14px}
.insight-grid-main{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}
.insight-grid>.panel{min-width:0}
.insight-product-share{margin-bottom:14px}
.insight-note{margin:7px 0 0;color:var(--muted);font-size:11px}
.insight-line{display:grid;grid-template-columns:max-content minmax(0,1fr);column-gap:8px;padding:4px 0 0}
.insight-axis{position:relative;min-width:45px;color:var(--muted);font-size:10px;white-space:nowrap}
.insight-axis span{position:absolute;right:0;transform:translateY(-50%)}
.insight-line-plot{position:relative;height:144px;border-block:1px solid #e5eaf0;background:linear-gradient(to bottom,transparent calc(50% - .5px),#e5eaf0 calc(50% - .5px) calc(50% + .5px),transparent calc(50% + .5px))}
.insight-zero{position:absolute;left:0;right:0;border-top:1px solid #bdc9d6;z-index:1}
.insight-line-fill,.insight-line-stroke{position:absolute;inset:0;pointer-events:none}
.insight-line-fill{background:#e2ebf4}
.insight-line-stroke{background:#426b99;z-index:2}
.insight-point{position:absolute;width:20px;height:20px;transform:translate(-50%,-50%);display:grid;place-items:center;z-index:3}
.insight-point::before{content:"";width:7px;height:7px;border-radius:50%;background:#426b99;outline:1px solid white}
.insight-point:is(:focus,:hover){outline:0;z-index:4}
.insight-point:is(:focus,:hover)::before{outline:2px solid #213d60;outline-offset:2px}
.insight-point:is(:focus,:hover)::after{position:absolute;content:attr(data-tip);bottom:100%;left:50%;transform:translateX(-50%);width:max-content;max-width:165px;white-space:normal;padding:5px 7px;color:white;background:#213d60;border-radius:6px;font-size:11px;line-height:1.3;pointer-events:none}
.insight-point.first::after{left:0;transform:none}
.insight-point.last::after{left:auto;right:0;transform:none}
.insight-line-labels{grid-column:2;display:grid;grid-template-columns:repeat(var(--columns),minmax(0,1fr));text-align:center;padding-top:6px;color:var(--muted);font-size:10px}
.insight-line-labels span{line-height:1.25;overflow-wrap:anywhere}
.insight-share.is-ring{display:flex;align-items:center;gap:14px}
.insight-ring{width:108px;height:108px;border-radius:50%;flex:none;display:grid;place-items:center}
.insight-ring>div{width:81px;height:81px;border-radius:50%;background:#fff;text-align:center;display:grid;align-content:center;gap:3px;line-height:1.2}
.insight-ring small{font-size:10px;color:var(--muted)}
.insight-ring strong{font-size:14px}
.insight-share ul{flex:1;min-width:0;list-style:none;margin:0;padding:0;display:grid;gap:7px;font-size:12px}
.insight-share li{display:grid;grid-template-columns:9px minmax(0,1fr) auto;align-items:baseline;gap:7px}
.insight-share li i{width:8px;height:8px;border-radius:50%;background:var(--slice)}
.insight-share li span{overflow-wrap:anywhere}
.insight-share li small{color:var(--muted);font-size:10px;white-space:nowrap}
.insight-share li strong{text-align:right;font-variant-numeric:tabular-nums}
.insight-share-strip{display:flex;overflow:hidden;height:12px;border-radius:5px;margin:0 0 12px;gap:2px}
.insight-share-strip i{height:100%;min-width:0;flex-shrink:1}
.insight-heatmap{font-size:11px;table-layout:fixed;border-collapse:separate;border-spacing:3px;width:100%}
.insight-heatmap th,.insight-heatmap td{white-space:normal;text-align:center;padding:4px 1px;border:0;overflow-wrap:anywhere}
.insight-heatmap th{background:white;color:var(--muted);font-weight:600;font-size:10px}
.insight-heatmap td{border-radius:4px;color:#203858;background:#eff3f7;font-weight:600}
.insight-heatmap .intensity-1{background:#dce7f1}
.insight-heatmap .intensity-2{background:#bacde0}
.insight-heatmap .intensity-3{background:#7797b9;color:#102947}
.insight-heatmap .intensity-4{background:#426b99;color:#fff}
.insight-waterfall-plot,.insight-waterfall-labels{display:grid;grid-template-columns:repeat(var(--columns),minmax(0,1fr));text-align:center}
.insight-waterfall-plot{height:114px;border-block:1px solid #e5eaf0;position:relative}
.insight-waterfall-slot{position:relative;min-width:0}
.insight-waterfall-bar{position:absolute;left:21%;width:58%;min-height:2px;background:#7595b5;border-radius:3px;z-index:2}
.insight-waterfall-bar.positive{background:#588876}
.insight-waterfall-bar.negative{background:#b27a70}
.insight-waterfall-bar:focus-visible{outline:2px solid #213d60;outline-offset:2px}
.insight-waterfall-labels{font-size:10px;color:var(--muted);padding-top:7px;line-height:1.3}
.insight-waterfall-labels span{min-width:0;overflow-wrap:anywhere;padding-inline:2px}
.insight-waterfall-labels strong{display:block;margin-top:3px;color:var(--ink);font-size:11px}
@container(max-width:760px){
  .insight-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-bottom:10px}
  .insight-kpis>div{padding:9px 10px}
  .insight-grid,.insight-grid-main{grid-template-columns:minmax(0,1fr);gap:9px;margin-bottom:9px}
  .insight-grid>.panel{margin-bottom:0!important}
}
@container(max-width:390px){
  .insight-ring{width:88px;height:88px}
  .insight-ring>div{width:65px;height:65px}
  .insight-share.is-ring{gap:8px}
  .insight-share li{gap:4px;font-size:11px}
  .insight-share li small{display:block}
}
@media print{
  .insight-grid,.insight-grid-main{grid-template-columns:minmax(0,1fr)}
  .insight-line,.insight-waterfall,.insight-heatmap,.insight-share{break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}
}
@container(max-width:600px) {
  .product-report-controls .product-report-modes{display:grid;width:100%;grid-template-columns:repeat(4,minmax(0,1fr))}
  .product-report-controls .product-report-modes button{min-width:0;margin:0;padding-inline:3px;font-size:11px;white-space:nowrap}
}
`;
