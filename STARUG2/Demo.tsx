import { useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip,
         ResponsiveContainer, ReferenceLine, LineChart, Line, Legend,
         AreaChart, Area, Label } from "recharts";

/* ═══════════════════════════════════════════════════════════════
   DESIGN — Terminal Grün
═══════════════════════════════════════════════════════════════ */
const BG    = "#060e06";
const BG2   = "#0a130a";
const BG3   = "#0d1a0d";
const G1    = "#22c55e";
const G2    = "#4ade80";
const G3    = "#86efac";
const GD    = "#166534";
const GDD   = "#1e2d1e";
const DIM   = "#4b5563";
const DIM2  = "#374151";
const RED   = "#ef4444";
const ORG   = "#f97316";
const YEL   = "#eab308";
const MONO  = "'JetBrains Mono', 'Courier New', monospace";

/* ═══════════════════════════════════════════════════════════════
   MATHEMATIK
═══════════════════════════════════════════════════════════════ */
function stdNormal() {
  let u=0,v=0;
  while(!u)u=Math.random(); while(!v)v=Math.random();
  return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);
}
function normCDF(x: number): number {
  const a1=0.254829592,a2=-0.284496736,a3=1.421413741,a4=-1.453152027,a5=1.061405429,p=0.3275911;
  const s=x<0?-1:1; x=Math.abs(x)/Math.SQRT2;
  const t=1/(1+p*x);
  return 0.5*(1+s*(1-(((((a5*t+a4)*t)+a3)*t+a2)*t+a1)*t*Math.exp(-x*x)));
}
function normInv(p: number): number {
  if(p<=0)return -Infinity; if(p>=1)return Infinity;
  const c=[-7.784894002430293e-3,-3.223964580411365e-1,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783];
  const d=[7.784695709041462e-3,3.224671290700398e-1,2.445134137142996,3.754408661907416];
  const a=[-3.969683028665376e1,2.209460984245205e2,-2.759285104469687e2,1.383577518672690e2,-3.066479806614716e1,2.506628277459239];
  const b=[-5.447609879822406e1,1.615858368580409e2,-1.556989798598866e2,6.680131188771972e1,-1.328068155288572e1];
  const pL=0.02425,pH=1-pL; let q,r;
  if(p<pL){q=Math.sqrt(-2*Math.log(p));return(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);}
  if(p<=pH){q=p-0.5;r=q*q;return(((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);}
  q=Math.sqrt(-2*Math.log(1-p));return-(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
}
function lognInv(p: number, mean: number, cv: number): number {
  const s2=Math.log(1+cv*cv), mu=Math.log(mean)-s2/2;
  return Math.exp(mu+Math.sqrt(s2)*normInv(p));
}
function sampleLN(mean: number, cv: number): number { return lognInv(Math.random(),mean,cv); }
function samplePoisson(lam: number): number {
  if(lam<=0)return 0;
  if(lam>30)return Math.max(0,Math.round(lam+Math.sqrt(lam)*stdNormal()));
  const L=Math.exp(-lam); let k=0,p=1; do{k++;p*=Math.random();}while(p>L); return k-1;
}
function cholesky3(r01: number, r02: number, r12: number): number[][] {
  const L=[[1,0,0],[r01,0,0],[r02,0,0]];
  L[1][1]=Math.sqrt(Math.max(0,1-r01*r01));
  L[2][1]=L[1][1]>1e-9?(r12-r02*r01)/L[1][1]:0;
  L[2][2]=Math.sqrt(Math.max(0,1-L[2][0]**2-L[2][1]**2));
  return L;
}
function gaussCopula3(L: number[][]): number[] {
  const z=[stdNormal(),stdNormal(),stdNormal()];
  return[L[0][0]*z[0],L[1][0]*z[0]+L[1][1]*z[1],L[2][0]*z[0]+L[2][1]*z[1]+L[2][2]*z[2]].map(normCDF);
}

/* ═══════════════════════════════════════════════════════════════
   FORMATIERUNG
═══════════════════════════════════════════════════════════════ */
const EUR = (v: number) => new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",maximumFractionDigits:0}).format(v);
const PCT = (v: number) => `${(v*100).toFixed(2)} %`;
const N   = (v: number) => v.toLocaleString("de-DE");

/* ═══════════════════════════════════════════════════════════════
   AMPEL
═══════════════════════════════════════════════════════════════ */
function ampel(p: number) {
  if(p<0.05) return {c:G1,  stufe:"I",   label:"KEINE BESTANDSGEFÄHRDUNG ERKENNBAR",          text:"Fortlaufende Überwachung aufrechterhalten"};
  if(p<0.10) return {c:"#84cc16",stufe:"II",label:"GERINGE GEFÄHRDUNG",   text:"Liquiditätspuffer prüfen · Überwachung intensivieren"};
  if(p<0.20) return {c:YEL, stufe:"III", label:"BESTANDSGEFÄHRDENDE ENTWICKLUNG MÖGLICH",           text:"Geeignete Gegenmaßnahmen einleiten · Überwachungsorgan unterrichten (§1 StaRUG)"};
  if(p<0.35) return {c:ORG, stufe:"IV",  label:"BESTANDSGEFÄHRDENDE ENTWICKLUNG WAHRSCHEINLICH",         text:"Unverzüglich Bericht an Überwachungsorgan · Gegenmaßnahmen ergreifen (§1 StaRUG)"};
  return           {c:RED,  stufe:"V",   label:"BESTANDSGEFÄHRDUNG AKUT", text:"Insolvenzantragspflicht prüfen · §15a InsO beachten"};
}

/* ═══════════════════════════════════════════════════════════════
   RISIKOKATEGORIEN
═══════════════════════════════════════════════════════════════ */
const RISK_CATS = [
  {id:"umsatz",         label:"Umsatzrisiken",                pflicht:true,  modell:"LogNormal + Sprung"},
  {id:"diesel",         label:"Energiekosten",                pflicht:false, modell:"LogNormal · Copula"},
  {id:"personal",       label:"Personalrisiken",              pflicht:false, modell:"Normal"},
  {id:"forderung",      label:"Forderungsausfälle",           pflicht:false, modell:"Compound-Poisson"},
  {id:"hgb",            label:"HGB §407–450 / CMR",           pflicht:false, modell:"Compound-Poisson"},
  {id:"dsgvo",          label:"DSGVO-Bußgelder",              pflicht:false, modell:"Bernoulli × LogNormal"},
  {id:"iso",            label:"ISO-Compliance",               pflicht:false, modell:"Bernoulli × Pauschale"},
  {id:"versicherung",   label:"Versicherungs-Obliegenheiten", pflicht:false, modell:"Bernoulli × LogNormal"},
  {id:"diskriminierung",label:"AGG-Verstöße",                 pflicht:false, modell:"Bernoulli × Pauschale"},
];

const METHODIK = [
  {key:"Umsatz",             dist:"LogNormal + Bernoulli-Sprung",     quelle:"Aitchison & Brown (1957)"},
  {key:"Dieselkosten",       dist:"LogNormal via Gauß-Copula",        quelle:"Pindyck (2004)"},
  {key:"Forderungsausfälle", dist:"Compound-Poisson × LogNormal",     quelle:"Klugman et al. (2012)"},
  {key:"Korrelation",        dist:"Gauß-Copula + Cholesky",           quelle:"Embrechts, McNeil (2002)"},
  {key:"DSGVO / HGB",        dist:"Bernoulli × LogNormal (gecapped)", quelle:"Art. 83 DSGVO · HGB §407"},
  {key:"Numerik",            dist:"Box-Muller · Acklam Φ⁻¹",         quelle:"Fehler < 1.2·10⁻⁷"},
];

const DEF = {
  umsatz_mean:2400000, umsatz_cv:0.18, umsatz_jump_prob:0.06, umsatz_jump_size:0.22,
  diesel_anteil:0.22, diesel_cv:0.25,
  personal_anteil:0.30, personal_cv:0.05,
  maut_anteil:0.08, fix_kosten:360000,
  ausfall_lambda:3.5, ausfall_mean_single:18000, ausfall_cv_single:1.8,
  hgb_lambda:2.0, hgb_mean_schaden:25000,
  dsgvo_prob:0.04, dsgvo_mean_bussgeld:45000,
  iso_prob:0.06, iso_mean_kosten:18000,
  vers_prob:0.03, vers_mean_schaden:60000,
  agg_prob:0.02, agg_mean_schaden:15000,
  eigenkapital:280000, schulden:1200000, zinssatz:0.055, tilgung:180000,
  rho_ud:0.55, rho_ua:-0.40, rho_da:0.10,
  n_sim:100000, n_jahre:3,
};

type Params = typeof DEF;
type Active = Record<string, boolean>;
type DeaktEntry = {id:string; label:string; ts:string};

/* ═══════════════════════════════════════════════════════════════
   HAUPT-KOMPONENTE
═══════════════════════════════════════════════════════════════ */
export default function Demo() {
  const [params, setParams]     = useState<Params>(DEF);
  const [active, setActive]     = useState<Active>(
    Object.fromEntries(RISK_CATS.map(c=>[c.id, ["umsatz","diesel","forderung"].includes(c.id)]))
  );
  const [result, setResult]     = useState<any>(null);
  const [running, setRunning]   = useState(false);
  const [progress, setProgress] = useState(0);
  const [tab, setTab]           = useState("konfig");
  const [deaktLog, setDeaktLog] = useState<DeaktEntry[]>([]);
  const workerRef = useRef<Worker|null>(null);

  const sp = (k: string, v: string) => setParams(p=>({...p,[k]:parseFloat(v)||0}));

  const toggleCat = (id: string) => {
    const cat = RISK_CATS.find(c=>c.id===id)!;
    if(cat.pflicht) return;
    const wasActive = active[id];
    setActive(a=>({...a,[id]:!a[id]}));
    if(wasActive) setDeaktLog(l=>[...l,{id,label:cat.label,ts:new Date().toLocaleString("de-DE")}]);
    else          setDeaktLog(l=>l.filter(x=>x.id!==id));
  };

  const runSim = useCallback(()=>{
    if(workerRef.current) workerRef.current.terminate();
    setRunning(true);
    setProgress(0);

    const worker = new Worker(new URL('./sim-worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent) => {
      if(e.data.type === "progress") {
        setProgress(Math.round((e.data.done / e.data.total) * 100));
      }
      if(e.data.type === "result") {
        const d = e.data.data;
        setResult({...d, deaktiviert:[...deaktLog], ts:new Date().toLocaleString("de-DE")});
        setTab("ergebnis");
        setRunning(false);
        setProgress(100);
        worker.terminate();
        workerRef.current = null;
      }
    };

    worker.postMessage({ params, active });
  },[params,active,deaktLog]);

  /* ── UI-BAUSTEINE ── */
  const Box = ({title,children,style={}}: {title?:string,children:React.ReactNode,style?:React.CSSProperties}) => (
    <div style={{background:BG2,border:`1px solid ${GDD}`,borderRadius:4,padding:16,...style}}>
      {title&&<div style={{fontFamily:MONO,fontSize:11,color:G1,letterSpacing:3,marginBottom:12}}>{title}</div>}
      {children}
    </div>
  );

  const Row = ({label,k,unit="€",step=1000,min=0,hint}: {label:string,k:string,unit?:string,step?:number,min?:number,max?:number,hint?:string}) => (
    <div style={{marginBottom:7}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
        <span style={{fontFamily:MONO,fontSize:11,color:G3,flex:1}}>{label}</span>
        <div style={{display:"flex",alignItems:"center",gap:4}}>
          <input type="number" value={(params as any)[k]} step={step} min={min}
            onChange={e=>sp(k,e.target.value)}
            style={{width:108,background:BG3,border:`1px solid ${GD}`,color:G2,
              fontFamily:MONO,fontSize:11,padding:"3px 7px",textAlign:"right",outline:"none",borderRadius:2}}/>
          <span style={{fontFamily:MONO,fontSize:10,color:DIM,width:26}}>{unit}</span>
        </div>
      </div>
      {hint&&<div style={{fontFamily:MONO,fontSize:9,color:DIM2,marginTop:2}}>{hint}</div>}
    </div>
  );

  const TabBtn = ({id,label}: {id:string,label:string}) => (
    <button onClick={()=>setTab(id)} style={{
      fontFamily:MONO,fontSize:10,padding:"6px 16px",letterSpacing:1,
      background:tab===id?GD:BG2, color:tab===id?G2:DIM,
      border:`1px solid ${tab===id?G1:GDD}`, cursor:"pointer",borderRadius:2,
    }}>{label}</button>
  );

  const am = result ? ampel(result.prob) : null;

  return (
    <div style={{background:BG,minHeight:"100vh",color:G3,fontFamily:MONO}}>

      {/* HEADER */}
      <div style={{background:BG2,borderBottom:`2px solid ${GD}`,padding:"16px 28px"}}>
        <div style={{maxWidth:1100,margin:"0 auto",display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:12}}>
          <div>
            <div style={{fontSize:9,color:G1,letterSpacing:4,marginBottom:4}}>§1 STARUG · KRISENFRÜHERKENNUNG · MONTE CARLO</div>
            <div style={{fontSize:20,color:G2,letterSpacing:1,fontWeight:700}}>Krisenfrüherkennung für Transportbetriebe</div>
            <div style={{fontSize:10,color:DIM,marginTop:3}}>Gauß-Copula · Log-Normal · Compound-Poisson · Sprungdiffusion</div>
          </div>
          {result&&am&&(
            <div style={{background:am.c+"15",border:`2px solid ${am.c}`,borderRadius:4,padding:"10px 20px",textAlign:"center"}}>
              <div style={{fontSize:9,color:am.c,letterSpacing:2,marginBottom:2}}>{am.label}</div>
              <div style={{fontSize:30,fontWeight:700,color:am.c,lineHeight:1}}>{PCT(result.prob)}</div>
              <div style={{fontSize:9,color:DIM,marginTop:2}}>BESTANDSGEFÄHRDUNG</div>
            </div>
          )}
        </div>
      </div>

      <div style={{maxWidth:1100,margin:"0 auto",padding:"20px 28px 60px"}}>

        {/* TABS */}
        <div style={{display:"flex",gap:4,marginBottom:20,flexWrap:"wrap"}}>
          <TabBtn id="konfig"   label="⚙ RISIKO-KONFIGURATOR"/>
          <TabBtn id="methodik" label="∑ METHODIK"/>
          <TabBtn id="params"   label="≡ PARAMETER"/>
          <TabBtn id="ergebnis" label="◈ ERGEBNIS"/>
        </div>

        {/* ── KONFIGURATOR ── */}
        {tab==="konfig"&&(
          <div>
            <div style={{fontSize:11,color:DIM,marginBottom:16,lineHeight:1.8}}>
              Aktivieren Sie die relevanten Risikokategorien für Ihr Unternehmen.<br/>
              <span style={{color:ORG}}>▶ Jeder Ausschluss wird mit Zeitstempel protokolliert.</span>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:10,marginBottom:20}}>
              {RISK_CATS.map(cat=>{
                const on=active[cat.id];
                return(
                  <div key={cat.id} onClick={()=>toggleCat(cat.id)} style={{
                    background:on?BG2:BG, border:`1px solid ${on?G1+"66":GDD}`,
                    borderRadius:4, padding:"12px 14px",
                    cursor:cat.pflicht?"default":"pointer",
                    opacity:on?1:0.55, transition:"all 0.15s",
                  }}>
                    <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:6}}>
                      <div style={{
                        width:16,height:16,borderRadius:2,flexShrink:0,
                        background:on?G1:BG3, border:`2px solid ${on?G1:GDD}`,
                        display:"flex",alignItems:"center",justifyContent:"center",
                        fontSize:11,color:BG,fontWeight:700,
                      }}>{on?"✓":""}</div>
                      <span style={{fontSize:12,color:on?G2:DIM,fontWeight:on?700:400}}>{cat.label}</span>
                      {cat.pflicht&&(
                        <span style={{marginLeft:"auto",fontSize:9,color:G1,
                          border:`1px solid ${GD}`,padding:"1px 5px",borderRadius:2,letterSpacing:1}}>
                          PFLICHT
                        </span>
                      )}
                    </div>
                    <div style={{fontSize:9,color:DIM,letterSpacing:1}}>{cat.modell}</div>
                  </div>
                );
              })}
            </div>
            {deaktLog.length>0&&(
              <Box title="PROTOKOLL AUSGESCHLOSSENER ENTWICKLUNGEN">
                {deaktLog.map((e,i)=>(
                  <div key={i} style={{display:"flex",gap:16,padding:"5px 0",borderBottom:`1px solid ${GDD}`,fontSize:11}}>
                    <span style={{color:DIM,minWidth:130}}>{e.ts}</span>
                    <span style={{color:ORG}}>{e.label}</span>
                    <span style={{color:DIM2}}>// vom Anwender ausgeschlossen</span>
                  </div>
                ))}
                <div style={{fontSize:10,color:DIM,marginTop:10}}>Diese Einträge werden dokumentiert.</div>
              </Box>
            )}
          </div>
        )}

        {/* ── METHODIK ── */}
        {tab==="methodik"&&(
          <div>
            <Box title="MONTE-CARLO-SIMULATION — GRUNDPRINZIP" style={{marginBottom:14}}>
              <div style={{fontSize:12,color:G3,lineHeight:1.8,marginBottom:12}}>
                Anstatt einen einzigen Zukunftspfad zu berechnen, werden{" "}
                <span style={{color:G2}}>{N(params.n_sim)} Szenarien</span> simuliert —
                jedes mit zufällig gezogenen Werten aus wissenschaftlich kalibrierten Verteilungen,
                verknüpft über eine Gauß-Copula. Das Ergebnis ist eine vollständige
                Wahrscheinlichkeitsverteilung aller möglichen Zukünfte.
              </div>
              <div style={{background:BG3,padding:12,borderRadius:3,fontSize:11,color:DIM,lineHeight:1.9}}>
                <span style={{color:G1}}>for</span> s <span style={{color:G1}}>in</span> 1..{N(params.n_sim)}:<br/>
                <span style={{paddingLeft:16}}>  [U₁, U₂, U₃] = gauss_copula(Cholesky(Σ))</span><br/>
                <span style={{paddingLeft:16}}>  Umsatz  = LogNormal⁻¹(U₁, μ, CV) + Sprung</span><br/>
                <span style={{paddingLeft:16}}>  Diesel  = LogNormal⁻¹(U₂, μ·anteil, CV)</span><br/>
                <span style={{paddingLeft:16}}>  Ausfall = Σ LogNormal_i(Poisson(λ·U₃))</span><br/>
                <span style={{paddingLeft:16}}>  if EK &lt; 0: insolvent++</span><br/>
                <span style={{color:G2}}>P(Bestandsgefährdung) = insolvent / {N(params.n_sim)}</span>
              </div>
            </Box>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              {METHODIK.map(m=>(
                <Box key={m.key}>
                  <div style={{fontSize:11,color:G2,fontWeight:700,marginBottom:4}}>{m.key}</div>
                  <div style={{fontSize:11,color:G3,marginBottom:6}}>{m.dist}</div>
                  <div style={{fontSize:10,color:DIM}}>{m.quelle}</div>
                </Box>
              ))}
            </div>
          </div>
        )}

        {/* ── PARAMETER ── */}
        {tab==="params"&&(
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
            {active.umsatz&&(<Box title="UMSATZ · LOG-NORMAL + SPRUNG">
              <Row label="Jahresumsatz Ø"  k="umsatz_mean"      step={50000}/>
              <Row label="CV"              k="umsatz_cv"        unit="—" step={0.01} min={0.01} hint="0.10–0.25 typisch"/>
              <Row label="Sprung-Prob."    k="umsatz_jump_prob" unit="—" step={0.01} hint="Konjunkturschock p.a."/>
            </Box>)}
            {active.diesel&&(<Box title="DIESEL · LOG-NORMAL (COPULA)">
              <Row label="Anteil Umsatz"   k="diesel_anteil"    unit="—" step={0.01}/>
              <Row label="CV"              k="diesel_cv"        unit="—" step={0.01} hint="Spotmarkt: 0.20–0.35"/>
              <Row label="ρ(Umsatz,Diesel)"k="rho_ud"           unit="—" step={0.05} min={-0.9}/>
            </Box>)}
            {active.personal&&(<Box title="PERSONAL · NORMAL">
              <Row label="Anteil Umsatz"   k="personal_anteil"  unit="—" step={0.01}/>
              <Row label="CV"              k="personal_cv"      unit="—" step={0.005} hint="Tariflöhne: 0.03–0.08"/>
            </Box>)}
            {active.forderung&&(<Box title="FORDERUNGSAUSFÄLLE · COMPOUND-POISSON">
              <Row label="Ausfälle/Jahr λ" k="ausfall_lambda"        unit="#" step={0.5}/>
              <Row label="Ø Einzelschaden" k="ausfall_mean_single"   step={1000}/>
              <Row label="CV Einzelschaden"k="ausfall_cv_single"     unit="—" step={0.1} hint="1.5–2.5 bei KMU"/>
              <Row label="ρ(Umsatz,Ausfall)"k="rho_ua"              unit="—" step={0.05} min={-0.9}/>
            </Box>)}
            {active.hgb&&(<Box title="HGB §407–450 / CMR">
              <Row label="Schadenfälle/Jahr λ" k="hgb_lambda"       unit="#" step={0.5}/>
              <Row label="Ø Schadenhöhe"       k="hgb_mean_schaden" step={1000}/>
            </Box>)}
            {active.dsgvo&&(<Box title="DSGVO-BUSSGELDER">
              <Row label="Prob. Verstoß/Jahr"  k="dsgvo_prob"          unit="—" step={0.01}/>
              <Row label="Ø Bußgeld"           k="dsgvo_mean_bussgeld" step={1000} hint="Cap: 4% Umsatz"/>
            </Box>)}
            {(active.iso||active.diskriminierung||active.versicherung)&&(
              <Box title="COMPLIANCE / ISO / AGG / VERSICHERUNG">
                {active.iso&&<><Row label="ISO: Prob."        k="iso_prob"         unit="—" step={0.01}/><Row label="ISO: Ø Kosten"   k="iso_mean_kosten"   step={1000}/></>}
                {active.versicherung&&<><Row label="Vers.: Prob."     k="vers_prob"        unit="—" step={0.01}/><Row label="Vers.: Ø Schaden" k="vers_mean_schaden" step={1000}/></>}
                {active.diskriminierung&&<><Row label="AGG: Prob."        k="agg_prob"         unit="—" step={0.01}/><Row label="AGG: Ø Schaden"  k="agg_mean_schaden"  step={1000}/></>}
              </Box>
            )}
            <Box title="BILANZ & FINANZIERUNG">
              <Row label="Eigenkapital"    k="eigenkapital" step={10000}/>
              <Row label="Fremdkapital"    k="schulden"     step={50000}/>
              <Row label="Zinssatz"        k="zinssatz"     unit="—" step={0.0025}/>
              <Row label="Tilgung p.a."    k="tilgung"      step={10000}/>
              <Row label="Fixkosten p.a."  k="fix_kosten"   step={10000}/>
            </Box>
            <Box title="SIMULATION">
              <Row label="Läufe" k="n_sim"   unit="#" step={10000} min={1000} max={100000} hint="Max: 100.000 · Empfehlung: ≥ 50.000"/>
              <Row label="Jahre" k="n_jahre" unit="a" step={1}    min={1}    hint="StaRUG: mind. 2 Jahre"/>
            </Box>
          </div>
        )}

        {/* ── ERGEBNIS ── */}
        {tab==="ergebnis"&&(
          result&&am?(
            <div>
              <div style={{background:am.c+"12",border:`2px solid ${am.c}`,borderRadius:4,
                padding:"14px 20px",marginBottom:16,display:"flex",alignItems:"center",gap:16,flexWrap:"wrap"}}>
                <div style={{width:18,height:18,borderRadius:"50%",background:am.c,
                  boxShadow:`0 0 12px ${am.c}`,flexShrink:0}}/>
                <div>
                  <div style={{fontSize:10,color:am.c,letterSpacing:2,fontWeight:700}}>STUFE {am.stufe} · {am.label}</div>
                  <div style={{fontSize:12,color:G3,marginTop:2}}>{am.text}</div>
                </div>
                <div style={{marginLeft:"auto",textAlign:"right"}}>
                  <div style={{fontSize:36,fontWeight:700,color:am.c,lineHeight:1}}>{PCT(result.prob)}</div>
                  <div style={{fontSize:9,color:DIM}}>WAHRSCHEINLICHKEIT EINER BESTANDSGEFÄHRDUNG</div>
                </div>
                <div style={{fontSize:10,color:DIM,width:"100%",borderTop:`1px solid ${GDD}`,paddingTop:8}}>
                  Erstellt: {result.ts} · {N(result.n_sim)} Simulationsläufe · {params.n_jahre} Jahre · {result.gefaehrdet} bestandsgefährdet
                  {result.anzahlZahlungsunfaehig>0&&` · davon ${result.anzahlZahlungsunfaehig} zahlungsunfähig (§17 InsO)`}
                  {result.anzahlUeberschuldet>0&&` · ${result.anzahlUeberschuldet} überschuldet (§19 InsO)`}
                </div>
              </div>

              <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:8,marginBottom:14}}>
                {([["P5 · Worst",result.p5,RED],["P25",result.p25,ORG],["Median",result.p50,G3],["P75",result.p75,G1],["P95 · Best",result.p95,G2]] as [string,number,string][])
                  .map(([l,v,c])=>(
                  <Box key={l} style={{textAlign:"center",padding:"10px 8px"}}>
                    <div style={{fontSize:9,color:DIM,marginBottom:4}}>{l}</div>
                    <div style={{fontSize:14,fontWeight:700,color:c}}>{EUR(v)}</div>
                    <div style={{fontSize:9,color:DIM2,marginTop:2}}>CF p.a.</div>
                  </Box>
                ))}
              </div>

              {/* CASHFLOW-VERTEILUNG */}
              <Box title={`CASHFLOW-VERTEILUNG · JAHR ${params.n_jahre}`} style={{marginBottom:12}}>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={result.hist_data} margin={{top:0,right:0,left:20,bottom:0}}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GDD}/>
                    <XAxis dataKey="x" tickFormatter={(v:number)=>`${(v/1000).toFixed(0)}k`} tick={{fontSize:11,fill:G3,fontFamily:MONO}}>
                      <Label value="Cashflow [€]" position="insideBottom" offset={-2} fill={G2} fontSize={11} fontFamily={MONO}/>
                    </XAxis>
                    <YAxis tick={{fontSize:11,fill:G3,fontFamily:MONO}}>
                      <Label value="Szenarien [#]" angle={-90} position="center" dx={-20} fill={G2} fontSize={11} fontFamily={MONO}/>
                    </YAxis>
                    <Tooltip labelFormatter={(v:number)=>`CF ≈ ${EUR(v)}`} formatter={(v:number)=>[`${v} Szenarien`]}
                      contentStyle={{background:BG2,border:`1px solid ${GD}`,fontFamily:MONO,fontSize:12,color:G2}}/>
                    <ReferenceLine x={0} stroke={RED} strokeDasharray="4 4"/>
                    <Bar dataKey="cnt" radius={[1,1,0,0]}>
                      {result.hist_data.map((d:any,i:number)=><Cell key={i} fill={d.x<0?RED+"55":G1+"66"}/>)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Box>

              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:14}}>
                {/* ERTRAGSVORSCHAU */}
                <Box title={`ERTRAGSVORSCHAU · ${params.n_jahre} JAHRE · WOCHENSCHRITTE`}>
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={result.trend} margin={{top:5,right:10,left:20,bottom:0}}>
                      <CartesianGrid strokeDasharray="3 3" stroke={GDD}/>
                      <XAxis dataKey="woche" tick={{fontSize:11,fill:G3,fontFamily:MONO}}
                        interval={Math.floor(result.trend.length/6)}/>
                      <YAxis tickFormatter={(v:number)=>`${(v/1000).toFixed(0)}k`} tick={{fontSize:11,fill:G3,fontFamily:MONO}}>
                        <Label value="Ertrag [€]" angle={-90} position="center" dx={-20} fill={G2} fontSize={11} fontFamily={MONO}/>
                      </YAxis>
                      <Tooltip labelFormatter={(v:string)=>v}
                        formatter={(v:number,name:string)=>[EUR(v),name]}
                        contentStyle={{background:BG2,border:`1px solid ${GD}`,fontFamily:MONO,fontSize:12,color:G2}}/>
                      <ReferenceLine y={0} stroke={RED} strokeDasharray="4 4"/>
                      {result.zahlungsunfaehigMarker&&(
                        <ReferenceLine x={result.zahlungsunfaehigMarker} stroke={RED} strokeWidth={2} strokeDasharray="8 4">
                          <Label value="▼ §17 InsO" position="top" fill={RED} fontSize={11} fontFamily={MONO} fontWeight={700}/>
                        </ReferenceLine>
                      )}
                      {result.ueberschuldungMarker&&(
                        <ReferenceLine x={result.ueberschuldungMarker} stroke={ORG} strokeWidth={2} strokeDasharray="8 4">
                          <Label value="▼ §19 InsO" position="top" fill={ORG} fontSize={11} fontFamily={MONO} fontWeight={700}/>
                        </ReferenceLine>
                      )}
                      <Line dataKey="p95"    stroke={G1}  strokeWidth={2} dot={false} name="P95 · Best"/>
                      <Line dataKey="p75"    stroke={"#84cc16"} strokeWidth={2} dot={false} name="P75"/>
                      <Line dataKey="median" stroke={G2}  strokeWidth={3} dot={false} name="Median"/>
                      <Line dataKey="p25"    stroke={ORG} strokeWidth={2} dot={false} name="P25"/>
                      <Line dataKey="p5"     stroke={RED} strokeWidth={2} dot={false} name="P5 · Worst"/>
                      <Legend wrapperStyle={{fontSize:10,fontFamily:MONO,color:G3}}/>
                    </LineChart>
                  </ResponsiveContainer>
                </Box>

                {/* ZAHLUNGSMITTELBESTAND §17 InsO */}
                <Box title={`ZAHLUNGSMITTELBESTAND · §17 InsO · ${params.n_jahre} JAHRE`}>
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={result.zahlungsmittelTrend} margin={{top:5,right:10,left:20,bottom:0}}>
                      <CartesianGrid strokeDasharray="3 3" stroke={GDD}/>
                      <XAxis dataKey="woche" tick={{fontSize:11,fill:G3,fontFamily:MONO}}
                        interval={Math.floor((result.zahlungsmittelTrend?.length||1)/6)}/>
                      <YAxis tickFormatter={(v:number)=>`${(v/1000).toFixed(0)}k`} tick={{fontSize:11,fill:G3,fontFamily:MONO}}>
                        <Label value="Zahlungsmittel [€]" angle={-90} position="center" dx={-20} fill={G2} fontSize={11} fontFamily={MONO}/>
                      </YAxis>
                      <Tooltip labelFormatter={(v:string)=>v}
                        formatter={(v:number,name:string)=>[EUR(v),name]}
                        contentStyle={{background:BG2,border:`1px solid ${GD}`,fontFamily:MONO,fontSize:12,color:G2}}/>
                      <ReferenceLine y={0} stroke={RED} strokeWidth={2} strokeDasharray="8 4">
                        <Label value="ZAHLUNGSUNFÄHIGKEIT §17 InsO" position="insideTopRight" fill={RED} fontSize={11} fontFamily={MONO} fontWeight={700}/>
                      </ReferenceLine>
                      {result.zahlungsunfaehigMarker&&(
                        <ReferenceLine x={result.zahlungsunfaehigMarker} stroke={RED} strokeWidth={2} strokeDasharray="8 4">
                          <Label value="▼ §17 InsO" position="top" fill={RED} fontSize={11} fontFamily={MONO} fontWeight={700}/>
                        </ReferenceLine>
                      )}
                      <Line dataKey="p95"    stroke={G1}  strokeWidth={2} dot={false} name="P95"/>
                      <Line dataKey="p75"    stroke={"#84cc16"} strokeWidth={2} dot={false} name="P75"/>
                      <Line dataKey="median" stroke={G2}  strokeWidth={3} dot={false} name="Median"/>
                      <Line dataKey="p25"    stroke={ORG} strokeWidth={2} dot={false} name="P25"/>
                      <Line dataKey="p5"     stroke={RED} strokeWidth={2} dot={false} name="P5"/>
                      <Legend wrapperStyle={{fontSize:10,fontFamily:MONO,color:G3}}/>
                    </LineChart>
                  </ResponsiveContainer>
                </Box>
              </div>

              {/* REINVERMÖGEN §19 InsO */}
              <Box title={`REINVERMÖGEN (VERMÖGEN − VERBINDLICHKEITEN) · §19 InsO · ${params.n_jahre} JAHRE`} style={{marginBottom:14}}>
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={result.reinvermoegenTrend} margin={{top:5,right:10,left:20,bottom:0}}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GDD}/>
                    <XAxis dataKey="woche" tick={{fontSize:11,fill:G3,fontFamily:MONO}}
                      interval={Math.floor((result.reinvermoegenTrend?.length||1)/6)}/>
                    <YAxis tickFormatter={(v:number)=>`${(v/1000).toFixed(0)}k`} tick={{fontSize:11,fill:G3,fontFamily:MONO}}>
                      <Label value="Reinvermögen [€]" angle={-90} position="center" dx={-20} fill={G2} fontSize={11} fontFamily={MONO}/>
                    </YAxis>
                    <Tooltip labelFormatter={(v:string)=>v}
                      formatter={(v:number,name:string)=>[EUR(v),name]}
                      contentStyle={{background:BG2,border:`1px solid ${GD}`,fontFamily:MONO,fontSize:12,color:G2}}/>
                    <ReferenceLine y={0} stroke={RED} strokeWidth={2} strokeDasharray="8 4">
                      <Label value="ÜBERSCHULDUNG §19 InsO" position="insideTopRight" fill={RED} fontSize={11} fontFamily={MONO} fontWeight={700}/>
                    </ReferenceLine>
                    {result.ueberschuldungMarker&&(
                      <ReferenceLine x={result.ueberschuldungMarker} stroke={RED} strokeWidth={2} strokeDasharray="8 4">
                        <Label value="▼ §19 InsO" position="top" fill={RED} fontSize={11} fontFamily={MONO} fontWeight={700}/>
                      </ReferenceLine>
                    )}
                    <Line dataKey="p95"    stroke={G1}  strokeWidth={2} dot={false} name="P95"/>
                    <Line dataKey="p75"    stroke={"#84cc16"} strokeWidth={2} dot={false} name="P75"/>
                    <Line dataKey="median" stroke={G2}  strokeWidth={3} dot={false} name="Median"/>
                    <Line dataKey="p25"    stroke={ORG} strokeWidth={2} dot={false} name="P25"/>
                    <Line dataKey="p5"     stroke={RED} strokeWidth={2} dot={false} name="P5"/>
                    <Legend wrapperStyle={{fontSize:10,fontFamily:MONO,color:G3}}/>
                  </LineChart>
                </ResponsiveContainer>
              </Box>

              {result.deaktiviert.length>0&&(
                <Box title="VOM ANWENDER AUSGESCHLOSSENE ENTWICKLUNGEN" style={{marginBottom:12,borderColor:ORG+"44"}}>
                  <div style={{fontSize:11,color:DIM,marginBottom:10}}>Die Verantwortung für den Ausschluss dieser Entwicklungen liegt beim Anwender.</div>
                  {result.deaktiviert.map((e:DeaktEntry,i:number)=>(
                    <div key={i} style={{display:"flex",gap:16,padding:"5px 0",borderBottom:`1px solid ${GDD}`,fontSize:11}}>
                      <span style={{color:DIM,minWidth:130}}>{e.ts}</span>
                      <span style={{color:ORG}}>{e.label}</span>
                    </div>
                  ))}
                </Box>
              )}

              <Box title="METHODISCHER NACHWEIS · KRISENFRÜHERKENNUNG §1 STARUG">
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:0}}>
                  {[
                    ["Umsatz","Log-Normal + Sprung · Aitchison & Brown (1957)"],
                    ["Diesel","Log-Normal via Copula · Pindyck (2004)"],
                    ["Forderungsausfälle","Compound-Poisson × LogNormal · Klugman (2012)"],
                    ["Korrelation","Gauß-Copula + Cholesky · Embrechts (2002)"],
                    ["Konvergenz",`σ_P ≈ ±${((Math.sqrt(result.prob*(1-result.prob)/result.n_sim))*100).toFixed(2)} Prozentpunkte`],
                    ["Läufe",`${N(result.n_sim)} · Acklam Φ⁻¹ (Fehler < 1.2·10⁻⁷)`],
                  ].map(([k,v])=>(
                    <div key={k} style={{display:"flex",gap:12,padding:"6px 0",borderBottom:`1px solid ${GDD}`}}>
                      <span style={{fontSize:10,color:DIM,minWidth:140}}>{k}</span>
                      <span style={{fontSize:11,color:G3}}>{v}</span>
                    </div>
                  ))}
                </div>
              </Box>
            </div>
          ):(
            <div style={{textAlign:"center",padding:"60px 0",color:DIM}}>
              <div style={{fontSize:14,color:G1,marginBottom:8}}>// Noch keine Simulation</div>
              <div style={{fontSize:12}}>Risiken konfigurieren → Parameter prüfen → Simulation starten</div>
            </div>
          )
        )}

        {/* RUN-BUTTON */}
        <div style={{marginTop:24,textAlign:"center"}}>
          <button onClick={runSim} disabled={running} style={{
            fontFamily:MONO,fontSize:13,letterSpacing:2,padding:"12px 44px",
            background:running?BG2:GD, color:running?DIM:G2,
            border:`1px solid ${running?GDD:G1}`,
            cursor:running?"not-allowed":"pointer",borderRadius:3,fontWeight:700,
          }}>
            {running?`⟳ SIMULIERE ${N(params.n_sim)} SZENARIEN … ${progress}%`
                    :`▶ SIMULATION STARTEN  ·  ${N(params.n_sim)} LÄUFE  ·  ${params.n_jahre} JAHRE`}
          </button>
          {running&&(
            <div style={{width:300,maxWidth:"80%",margin:"12px auto 0",background:BG3,borderRadius:2,height:6,overflow:"hidden"}}>
              <div style={{width:`${progress}%`,height:"100%",background:G1,transition:"width 0.2s",
                boxShadow:`0 0 8px ${G1}`}}/>
            </div>
          )}
        </div>
      </div>

      {/* FOOTER */}
      <div style={{background:BG2,borderTop:`1px solid ${GDD}`,padding:"14px 28px",
        display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10,
        fontFamily:MONO,fontSize:9,color:DIM,letterSpacing:1}}>
        <span>§1 STARUG · KRISENFRÜHERKENNUNG · KEIN BERATUNGSPRODUKT · PARAMETERWAHL LIEGT BEIM ANWENDER</span>
        <Link to="/impressum" style={{color:DIM,textDecoration:"none",borderBottom:`1px solid ${GDD}`,paddingBottom:1}}>
          IMPRESSUM & DATENSCHUTZ
        </Link>
      </div>
    </div>
  );
}
