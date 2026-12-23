// Inlined by the renderer; the exported report has no asset or network dependencies.
export const reportStyles = `
:root{color-scheme:dark;--ink:#eef5ff;--muted:#a5b7cd;--panel:#121d2d;--edge:#2a3b51;
  --teal:#77f2c1;--blue:#95caff;--amber:#ffd08a;--red:#ffacb5;
  background:#0a111d;color:var(--ink);font:1rem/1.6 system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 80% 0,#192e45 0,transparent 40rem)}
.shell{width:min(76rem,calc(100% - 2.5rem));margin:auto}header{padding:clamp(2.7rem,8vw,6.5rem) 0 1.3rem}
h1,h2,h3,p,dl,pre{margin:0}p,li,dd{color:var(--muted)}h1{font-size:clamp(2.5rem,7vw,5.6rem);line-height:.98;
  letter-spacing:-.065em;margin:.55rem 0 1.15rem;text-wrap:balance}h2{font-size:1.55rem;line-height:1.2;letter-spacing:-.025em}
h3{font-size:1.05rem;line-height:1.35;overflow-wrap:anywhere}.eyebrow,.section-id,.label,.metric dt{
  font-size:.72rem;font-weight:750;letter-spacing:.13em;text-transform:uppercase}.eyebrow,.section-id{color:var(--teal)}
.summary{max-width:65ch;font-size:clamp(1rem,2.2vw,1.25rem);color:#c6d5e8}.timing{margin-top:1.5rem;display:flex;
  flex-wrap:wrap;gap:.85rem 2rem;border-top:1px solid var(--edge);padding-top:1rem}.timing dt{color:var(--muted)}
.timing dd{margin:0;color:var(--ink);font-variant-numeric:tabular-nums}.metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));
  gap:.65rem;padding:0;margin:1rem 0 2.75rem;list-style:none}.metric,.card,.status,details{background:var(--panel);
  border:1px solid var(--edge);border-radius:.9rem}.metric{padding:.85rem 1rem}.metric dt{min-height:2.35em;color:var(--muted)}
.metric dd{margin:.2rem 0 0}.pill{border:1px solid currentColor;border-radius:999px;padding:.12rem .55rem;
  display:inline-block;font-size:.76rem;font-weight:680;color:var(--blue);overflow-wrap:anywhere}.metric .pill{
  font:650 1.3rem/1.25 ui-monospace,monospace;padding:.24rem .6rem}.ok{color:var(--teal)}.warn{color:var(--amber)}
.off{color:var(--muted)}.section-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:.45rem 1rem;margin:0 0 .85rem}
.section-head .ledger{margin-left:auto;font-size:.85rem}.section{margin:0 0 2.5rem}.grid,.status-grid{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem}.status-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.card,.status{padding:1.15rem;min-width:0;overflow-wrap:anywhere}.card{border-left:2px solid var(--teal)}
.card.rejected{border-left-color:var(--amber)}.card-head{display:flex;align-items:baseline;justify-content:space-between;
  flex-wrap:wrap;gap:.45rem 1rem}.card .meta,.card .detail{margin-top:.6rem;font-size:.9rem}.detail{white-space:pre-wrap}
.status .pill{margin:.7rem 0}.status p+p{margin-top:.45rem}.status ul{margin:0;padding-left:1.2rem}.status li+li{margin-top:.4rem}
code,pre,time{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.88em}.diff,.audit{border:1px solid var(--edge);
  border-radius:.55rem;background:#080f19;overflow:auto}.diff{margin-top:.85rem}.diff span{display:block;padding:.18rem .6rem}
.diff .del{color:var(--red);background:#321e2a}.diff .add{color:var(--teal);background:#142c28}.checklist{margin:.7rem 0 0;padding:0;list-style:none}
.checklist li{display:flex;gap:.7rem}.checklist li+li{margin-top:.4rem}.checklist li::before{content:"";border:1px solid var(--teal);
  border-radius:.2rem;width:.75rem;height:.75rem;flex:none;margin-top:.45em}details{margin-top:1rem;padding:.8rem 1rem}
summary{cursor:pointer;font-weight:650;color:var(--blue)}summary:focus-visible{outline:2px solid var(--teal);outline-offset:.25rem}
.audit{margin-top:.75rem;padding:.8rem;max-height:26rem}aside{margin-bottom:2.5rem}footer{padding:1rem 0 2.5rem;color:var(--muted);font-size:.85rem}
@media(max-width:53rem){.metrics{grid-template-columns:repeat(3,minmax(0,1fr))}.status-grid{grid-template-columns:1fr}}
@media(max-width:36rem){.shell{width:calc(100% - 1.5rem)}.metrics,.grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .grid{grid-template-columns:1fr}.section-head .ledger{margin-left:0}}
@media print{:root{color-scheme:light;--ink:#142034;--muted:#304058;--panel:#fff;--edge:#aab7c9;--teal:#14614a;
  --blue:#234d76;--amber:#79500d;--red:#7b2639;background:#fff}body,.diff,.audit{background:#fff}.summary{color:var(--muted)}
  .diff .del{background:#fceff3}.diff .add{background:#eef8f2}.shell{width:100%}header{padding-top:.5rem}.card,.metric,.status{break-inside:avoid}}
`;
