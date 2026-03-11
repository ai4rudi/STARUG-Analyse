import { useState, useCallback, useRef } from "react";
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip,
         ResponsiveContainer, ReferenceLine, LineChart, Line, Legend, Area, AreaChart } from "recharts";

/* ═══════════════════════════════════════════════════════════════
   FONTS
═══════════════════════════════════════════════════════════════ */
const GFONT = `@import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700;900&family=Source+Sans+3:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');`;

/* ═══════════════════════════════════════════════════════════════
   FARBEN  (Weiß · Dunkelgrau · Orange — passend zu FSA24)
═══════════════════════════════════════════════════════════════ */
const C = {
  bg:        "#FFFFFF",
  bg2:       "#F5F5F8",
  bg3:       "#EBEDF2",
  ink:       "#1A2332",
  ink2:      "#3A4556",
  ink3:      "#9CA3AF",
  brass:     "#FF9900",
  brass2:    "#FFB340",
  brass3:    "#FFE0A0",
  red:       "#8B1A1A",
  red2:      "#C0392B",
  orange:    "#E67E00",
  yellow:    "#FFD700",
  green:     "#1A5C2A",
  green2:    "#2E7D32",
  rule:      "#D1D5DB",
  shadow:    "rgba(26,35,50,0.08)",
};

const SERIF  = "'Source Sans 3', system-ui, sans-serif";
const DISPLAY= "'Merriweather', Georgia, serif";
const MONO   = "'JetBrains Mono', 'Courier New', monospace";

/* ═══════════════════════════════════════════════════════════════
   MATHEMATIK
═══════════════════════════════════════════════════════════════ */
function stdNormal() {
  let u=0,v=0;
  while(!u)u=Math.random(); while(!v)v=Math.random();
  return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);
}
function normCDF(x){
  const a1=0.254829592,a2=-0.284496736,a3=1.421413741,a4=-1.453152027,a5=1.061405429,p=0.3275911;
  const s=x<0?-1:1; x=Math.abs(x)/Math.SQRT2;
  const t=1/(1+p*x);
  return 0.5*(1+s*(1-(((((a5*t+a4)*t)+a3)*t+a2)*t+a1)*t*Math.exp(-x*x)));
}
function normInv(p){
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
function lognInv(p,mean,cv){
  const s2=Math.log(1+cv*cv),mu=Math.log(mean)-s2/2;
  return Math.exp(mu+Math.sqrt(s2)*normInv(p));
}
function sampleLN(mean,cv){ return lognInv(Math.random(),mean,cv); }
function samplePoisson(lam){
  if(lam<=0)return 0;
  if(lam>30)return Math.max(0,Math.round(lam+Math.sqrt(lam)*stdNormal()));
  const L=Math.exp(-lam); let k=0,p=1; do{k++;p*=Math.random();}while(p>L); return k-1;
}
function cholesky3(r01,r02,r12){
  const L=[[1,0,0],[r01,0,0],[r02,0,0]];
  L[1][1]=Math.sqrt(Math.max(0,1-r01*r01));
  L[2][1]=L[1][1]>1e-9?(r12-r02*r01)/L[1][1]:0;
  L[2][2]=Math.sqrt(Math.max(0,1-L[2][0]**2-L[2][1]**2));
  return L;
}
function gaussCopula3(L){
  const z=[stdNormal(),stdNormal(),stdNormal()];
  return [L[0][0]*z[0],L[1][0]*z[0]+L[1][1]*z[1],L[2][0]*z[0]+L[2][1]*z[1]+L[2][2]*z[2]].map(normCDF);
}

/* ═══════════════════════════════════════════════════════════════
   FORMATIERUNG
═══════════════════════════════════════════════════════════════ */
const EUR = v=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",maximumFractionDigits:0}).format(v);
const PCT = v=>`${(v*100).toFixed(2)} %`;
const PCT1= v=>`${(v*100).toFixed(1)} %`;
const N   = v=>v.toLocaleString("de-DE");

/* ═══════════════════════════════════════════════════════════════
   AMPEL
═══════════════════════════════════════════════════════════════ */
function ampel(p){
  if(p<0.05) return {c:C.green,  stufe:"I",   label:"KEINE BESTANDSGEFÄHRDUNG ERKENNBAR",        text:"Fortlaufende Überwachung aufrechterhalten"};
  if(p<0.10) return {c:"#4A7C20",stufe:"II",  label:"GERINGE GEFÄHRDUNG",    text:"Liquiditätspuffer prüfen · Überwachung intensivieren"};
  if(p<0.20) return {c:C.yellow, stufe:"III", label:"BESTANDSGEFÄHRDENDE ENTWICKLUNG MÖGLICH",        text:"Geeignete Gegenmaßnahmen einleiten · Überwachungsorgan unterrichten (§1 StaRUG)"};
  if(p<0.35) return {c:C.orange, stufe:"IV",  label:"BESTANDSGEFÄHRDENDE ENTWICKLUNG WAHRSCHEINLICH",      text:"Unverzüglich Bericht an Überwachungsorgan · Gegenmaßnahmen ergreifen (§1 StaRUG)"};
  return             {c:C.red,   stufe:"V",   label:"BESTANDSGEFÄHRDUNG AKUT",text:"Insolvenzantragspflicht prüfen · §15a InsO beachten"};
}

/* ═══════════════════════════════════════════════════════════════
   RISIKO-KATEGORIEN (Fragen-Konfigurator)
═══════════════════════════════════════════════════════════════ */
const RISK_CATS = [
  {
    id:"umsatz", label:"Umsatzrisiken", icon:"§",
    desc:"Auftragsrückgang, Kundenverlust, Konjunktur, Spotmarktvolatilität",
    methode:"Log-Normal + Bernoulli-Sprungdiffusion",
    pflicht:true,
    felder:["umsatz_mean","umsatz_cv","umsatz_jump_prob"],
  },
  {
    id:"diesel", label:"Energiekostenrisiken", icon:"⛽",
    desc:"Dieselpreisschwankungen, Mauterhöhungen, CO₂-Abgaben",
    methode:"Log-Normal (korreliert via Gauß-Copula mit Umsatz)",
    pflicht:false,
    felder:["diesel_anteil","diesel_cv"],
  },
  {
    id:"personal", label:"Personalrisiken", icon:"👥",
    desc:"Tariferhöhungen, Fahrermangel, Krankheitsquote, Fluktuation",
    methode:"Normalverteilung (geringe Volatilität, tarifgebunden)",
    pflicht:false,
    felder:["personal_anteil","personal_cv"],
  },
  {
    id:"forderung", label:"Forderungsausfallrisiken", icon:"⚖",
    desc:"Insolvenzen von Auftraggebern, Zahlungsverzug, Factoring-Ausfälle",
    methode:"Compound-Poisson (Häufigkeit) × Log-Normal (Schadenhöhe)",
    pflicht:false,
    felder:["ausfall_lambda","ausfall_mean_single","ausfall_cv_single"],
  },
  {
    id:"hgb", label:"Haftungsrisiken HGB §407–450 / CMR", icon:"📦",
    desc:"Frachtführerhaftung, Beschädigung/Verlust, CMR-Überschreitung, Haftungsdurchbrechung",
    methode:"Compound-Poisson (Schadenereignisse) + Fixbetrag-Szenarien",
    pflicht:false,
    felder:["hgb_lambda","hgb_mean_schaden"],
  },
  {
    id:"dsgvo", label:"DSGVO / Datenschutz-Bußgelder", icon:"🔒",
    desc:"Verstöße gegen Art. 83 DSGVO, fehlende Verarbeitungsverzeichnisse, Datenpannen",
    methode:"Bernoulli-Ereignis × Log-Normal-Bußgeld (max. 4% Jahresumsatz)",
    pflicht:false,
    felder:["dsgvo_prob","dsgvo_mean_bussgeld"],
  },
  {
    id:"iso", label:"Compliance / ISO-Verstöße", icon:"✓",
    desc:"ISO 9001, ISO 39001 (Straßenverkehrssicherheit), Zertifizierungsverlust",
    methode:"Bernoulli-Ereignis × Pauschalbetrag (Rezertifizierung + Reputationsschaden)",
    pflicht:false,
    felder:["iso_prob","iso_mean_kosten"],
  },
  {
    id:"versicherung", label:"Versicherungs-Obliegenheiten", icon:"🛡",
    desc:"Leistungsverweigerung wg. Obliegenheitsverletzung, fehlende Deckung, Unterversicherung",
    methode:"Bernoulli-Ereignis × Log-Normal (Eigenanteil bei verweig. Leistung)",
    pflicht:false,
    felder:["vers_prob","vers_mean_schaden"],
  },
  {
    id:"diskriminierung", label:"AGG / Diskriminierung", icon:"⚠",
    desc:"Verstöße gegen das Allgemeine Gleichbehandlungsgesetz, Schadensersatzforderungen",
    methode:"Bernoulli-Ereignis × Pauschalbetrag",
    pflicht:false,
    felder:["agg_prob","agg_mean_schaden"],
  },
];

/* ═══════════════════════════════════════════════════════════════
   STANDARD-PARAMETER
═══════════════════════════════════════════════════════════════ */
const DEF = {
  // Umsatz
  umsatz_mean:2400000, umsatz_cv:0.18, umsatz_jump_prob:0.06, umsatz_jump_size:0.22,
  // Diesel
  diesel_anteil:0.22, diesel_cv:0.25,
  // Personal
  personal_anteil:0.30, personal_cv:0.05,
  // Maut / Fix
  maut_anteil:0.08, fix_kosten:360000,
  // Forderungsausfälle
  ausfall_lambda:3.5, ausfall_mean_single:18000, ausfall_cv_single:1.8,
  // HGB
  hgb_lambda:2.0, hgb_mean_schaden:25000,
  // DSGVO
  dsgvo_prob:0.04, dsgvo_mean_bussgeld:45000,
  // ISO
  iso_prob:0.06, iso_mean_kosten:18000,
  // Versicherung
  vers_prob:0.03, vers_mean_schaden:60000,
  // AGG
  agg_prob:0.02, agg_mean_schaden:15000,
  // Bilanz
  eigenkapital:280000, schulden:1200000, zinssatz:0.055, tilgung:180000,
  // Copula
  rho_ud:0.55, rho_ua:-0.40, rho_da:0.10,
  // Simulation
  n_sim:8000, n_jahre:3,
};

/* ═══════════════════════════════════════════════════════════════
   HAUPT-KOMPONENTE
═══════════════════════════════════════════════════════════════ */
export default function App() {
  const [params, setParams]   = useState(DEF);
  const [active, setActive]   = useState(
    Object.fromEntries(RISK_CATS.map(c=>[c.id, c.id==="umsatz"||c.id==="diesel"||c.id==="forderung"]))
  );
  const [result, setResult]   = useState(null);
  const [running, setRunning] = useState(false);
  const [section, setSection] = useState("konfigurator"); // konfigurator | methodik | simulation | ergebnis
  const [expandMeth, setExpandMeth] = useState(null);
  const [deaktLog, setDeaktLog] = useState([]);

  const sp = (k,v) => setParams(p=>({...p,[k]:parseFloat(v)||0}));

  const toggleCat = (id) => {
    const cat = RISK_CATS.find(c=>c.id===id);
    if(cat.pflicht) return;
    const wasActive = active[id];
    setActive(a=>({...a,[id]:!a[id]}));
    if(wasActive){
      setDeaktLog(l=>[...l,{
        id, label:cat.label,
        ts: new Date().toLocaleString("de-DE"),
        note:"Vom Nutzer bewusst deaktiviert"
      }]);
    } else {
      setDeaktLog(l=>l.filter(x=>x.id!==id));
    }
  };

  /* ── SIMULATION ── */
  const runSim = useCallback(()=>{
    setRunning(true);
    setTimeout(()=>{
      const p = params;
      const L = cholesky3(p.rho_ud, p.rho_ua, p.rho_da);
      let insolvent=0;
      const cf_end=[];
      const jahres=Array.from({length:p.n_jahre},()=>[]);

      for(let s=0;s<p.n_sim;s++){
        let ek=p.eigenkapital, fk=p.schulden, bankrott=false;
        for(let j=0;j<p.n_jahre;j++){
          if(bankrott){jahres[j].push(null);continue;}
          const [u_u,u_d,u_a]=gaussCopula3(L);

          // Umsatz
          let umsatz=lognInv(u_u,p.umsatz_mean,p.umsatz_cv);
          if(active.umsatz && Math.random()<p.umsatz_jump_prob)
            umsatz*=(1-Math.min(0.6,sampleLN(p.umsatz_jump_size,0.4)));
          umsatz=Math.max(0,umsatz);

          // Diesel
          const diesel=active.diesel?lognInv(u_d,umsatz*p.diesel_anteil,p.diesel_cv):umsatz*p.diesel_anteil;

          // Personal
          const personal=active.personal
            ?Math.max(0,umsatz*p.personal_anteil*(1+p.personal_cv*stdNormal()))
            :umsatz*p.personal_anteil;

          // Forderungsausfälle
          let ausfall=0;
          if(active.forderung){
            const lam=p.ausfall_lambda*(1+2*(1-u_a));
            const n=samplePoisson(lam);
            for(let i=0;i<n;i++) ausfall+=sampleLN(p.ausfall_mean_single,p.ausfall_cv_single);
            ausfall=Math.min(ausfall,umsatz*0.20);
          }

          // HGB
          let hgb_schaden=0;
          if(active.hgb){
            const n=samplePoisson(p.hgb_lambda);
            for(let i=0;i<n;i++) hgb_schaden+=sampleLN(p.hgb_mean_schaden,1.5);
            hgb_schaden=Math.min(hgb_schaden,umsatz*0.10);
          }

          // DSGVO
          let dsgvo=0;
          if(active.dsgvo && Math.random()<p.dsgvo_prob)
            dsgvo=Math.min(sampleLN(p.dsgvo_mean_bussgeld,1.2),umsatz*0.04);

          // ISO
          let iso=0;
          if(active.iso && Math.random()<p.iso_prob)
            iso=sampleLN(p.iso_mean_kosten,0.8);

          // Versicherung
          let vers=0;
          if(active.versicherung && Math.random()<p.vers_prob)
            vers=sampleLN(p.vers_mean_schaden,1.4);

          // AGG
          let agg=0;
          if(active.diskriminierung && Math.random()<p.agg_prob)
            agg=sampleLN(p.agg_mean_schaden,0.9);

          const maut=umsatz*p.maut_anteil;
          const zinsen=fk*p.zinssatz;
          const tilgung=Math.min(p.tilgung,fk);
          const kosten=diesel+personal+maut+p.fix_kosten+ausfall+hgb_schaden+dsgvo+iso+vers+agg+zinsen;
          const ebit=umsatz-kosten;
          const cashflow=ebit-tilgung;
          ek+=ebit; fk=Math.max(0,fk-tilgung);
          jahres[j].push(cashflow);
          if(ek<0||(cashflow<0&&Math.abs(cashflow)>ek*1.5)){bankrott=true;insolvent++;break;}
        }
        cf_end.push(bankrott?null:jahres[p.n_jahre-1].at(-1));
      }

      const valid=cf_end.filter(v=>v!==null).sort((a,b)=>a-b);
      const n=valid.length;
      const pct=q=>valid[Math.floor(n*q)]??0;
      const mean=valid.reduce((s,v)=>s+v,0)/n;

      // Histogramm
      const BINS=50,CMIN=-600000,CMAX=800000,bs=(CMAX-CMIN)/BINS;
      const hist=Array(BINS).fill(0);
      valid.forEach(v=>{const b=Math.min(BINS-1,Math.max(0,Math.floor((v-CMIN)/bs)));hist[b]++;});
      const hist_data=hist.map((cnt,i)=>({x:CMIN+i*bs+bs/2,cnt}));

      // Trend
      const trend=Array.from({length:p.n_jahre},(_,j)=>{
        const jv=jahres[j].filter(v=>v!==null).sort((a,b)=>a-b);
        const jn=jv.length;
        return {jahr:`Jahr ${j+1}`,p5:jv[Math.floor(jn*.05)]??0,p25:jv[Math.floor(jn*.25)]??0,median:jv[Math.floor(jn*.5)]??0,p75:jv[Math.floor(jn*.75)]??0,p95:jv[Math.floor(jn*.95)]??0};
      });

      setResult({prob:insolvent/p.n_sim,mean,p5:pct(.05),p25:pct(.25),p50:pct(.5),p75:pct(.75),p95:pct(.95),hist_data,trend,n_sim:p.n_sim,insolvent,aktiveRisiken:Object.entries(active).filter(([,v])=>v).map(([k])=>k),deaktiviert:[...deaktLog],ts:new Date().toLocaleString("de-DE")});
      setSection("ergebnis");
      setRunning(false);
    },100);
  },[params,active,deaktLog]);

  /* ── HELPER-KOMPONENTEN ── */
  const Rule = ()=>(
    <div style={{height:1,background:`linear-gradient(90deg,transparent,${C.rule},transparent)`,margin:"24px 0"}}/>
  );

  const Pill = ({children,color=C.brass})=>(
    <span style={{display:"inline-block",fontFamily:MONO,fontSize:10,padding:"2px 8px",
      background:color+"18",border:`1px solid ${color}44`,color,borderRadius:2,letterSpacing:1}}>
      {children}
    </span>
  );

  const NumInput = ({label,k,unit="€",step=1000,min=0,hint})=>(
    <div style={{marginBottom:8}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
        <label style={{fontSize:12,color:C.ink2,fontFamily:SERIF,flex:1}}>{label}</label>
        <div style={{display:"flex",alignItems:"center",gap:4}}>
          <input type="number" value={params[k]} step={step} min={min}
            onChange={e=>sp(k,e.target.value)}
            style={{width:110,padding:"4px 8px",fontFamily:MONO,fontSize:12,
              background:C.bg,border:`1px solid ${C.rule}`,color:C.ink,
              borderRadius:2,textAlign:"right",outline:"none",
              boxShadow:`inset 0 1px 3px ${C.shadow}`}}/>
          <span style={{fontSize:11,color:C.ink3,fontFamily:MONO,width:24}}>{unit}</span>
        </div>
      </div>
      {hint&&<div style={{fontSize:10,color:C.ink3,fontFamily:MONO,marginTop:2,paddingLeft:2}}>{hint}</div>}
    </div>
  );

  const SectionBtn = ({id,label})=>(
    <button onClick={()=>setSection(id)} style={{
      fontFamily:SERIF,fontSize:13,padding:"8px 20px",
      background:section===id?C.ink:C.bg,
      color:section===id?C.bg2:C.ink2,
      border:`1px solid ${section===id?C.ink:C.rule}`,
      borderRadius:2,cursor:"pointer",letterSpacing:0.5,
      transition:"all 0.2s"
    }}>{label}</button>
  );

  const am = result?ampel(result.prob):null;

  /* ── METHODIK-DATEN ── */
  const METHODIK = [
    {
      title:"Umsatz — Log-Normal mit Sprungdiffusion",
      dist:"LogNormal(μ_ln, σ_ln) + Bernoulli-Sprung",
      warum:`Umsatzprozesse in der Transportbranche sind multiplikativ — prozentuale Schwankungen dominieren, nicht absolute. Die Log-Normal-Verteilung ist das Standardmodell für solche Prozesse (Black & Scholes 1973, Aitchison & Brown 1957). Zusätzlich werden diskrete Schocks (Konjunktureinbruch, Verlust eines Großkunden) durch einen Bernoulli-Sprungprozess modelliert.`,
      formel:"μ_ln = ln(μ) − σ²/2 · σ_ln = √ln(1 + CV²)",
      params:"μ = Erwarteter Jahresumsatz · CV = Variationskoeffizient · p = Sprungwahrscheinlichkeit",
      quelle:"Aitchison & Brown (1957), The Lognormal Distribution · Black & Scholes (1973)",
    },
    {
      title:"Dieselkosten — Log-Normal via Gauß-Copula",
      dist:"LogNormal(μ_ln, σ_ln) mit Quantil aus Gauß-Copula",
      warum:`Energiepreise sind empirisch log-normal verteilt (Pindyck 2004). Die Verknüpfung mit dem Umsatz über eine Gauß-Copula (ρ ≈ 0.55) bildet die reale Abhängigkeit ab: höhere Auslastung bedeutet höheren Dieselverbrauch. Eine einfache Normalverteilung würde negative Preise zulassen und die Rechtsschieflage von Rohstoffpreisen unterschätzen.`,
      formel:"X_Diesel = F⁻¹_LN(Φ(L·Z)) · L = Cholesky(R) · Z ~ N(0,1)³",
      params:"Anteil am Umsatz (Ø) · CV · ρ(Umsatz, Diesel)",
      quelle:"Pindyck (2004), Volatility in Natural Gas and Oil Markets · Embrechts, McNeil (2002)",
    },
    {
      title:"Forderungsausfälle — Compound-Poisson-Prozess",
      dist:"S = Σᵢ₌₁ᴺ Xᵢ · N~Poisson(λ) · Xᵢ~LogNormal",
      warum:`Forderungsausfälle entstehen durch seltene, aber potenziell schwerwiegende Einzelereignisse (Kundeninsolvenzen). Das Compound-Poisson-Modell ist der actuarielle Standard für Kreditrisikomodellierung (Klugman et al. 2012). Eine einfache Normalverteilung unterschätzt systematisch Extremereignisse — genau jene, die eine GmbH in die Insolvenz treiben können. Der Poisson-Parameter wird über die Copula konjunkturabhängig justiert.`,
      formel:"E[S] = λ·μ_X · Var[S] = λ·(σ²_X + μ²_X)",
      params:"λ = Ø Ausfälle/Jahr · μ_X = Ø Einzelschaden · CV_X = Streuung Einzelschaden",
      quelle:"Klugman, Panjer, Willmot (2012), Loss Models · Grandell (1991), Aspects of Risk Theory",
    },
    {
      title:"Haftung HGB §407–450 / CMR",
      dist:"Compound-Poisson + Log-Normal-Schadenhöhe",
      warum:`Die Frachtführerhaftung nach HGB §§ 407 ff. und CMR ist betragsmäßig begrenzt (8.33 SZR/kg), kann aber bei grober Fahrlässigkeit oder Haftungsdurchbrechung unbegrenzt werden. Die Modellierung als Compound-Poisson mit rechtsschiefem Log-Normal-Einzel­schaden bildet das Schadenbild realer Transportschäden ab.`,
      formel:"Identisch Forderungsausfälle · Cap: min(S, 10% Umsatz)",
      params:"λ = Schadenhäufigkeit/Jahr · μ = Ø Schadenhöhe",
      quelle:"BGH-Rechtsprechung zur Haftungsdurchbrechung · HGB §§407–450 · CMR Art. 23",
    },
    {
      title:"DSGVO-Bußgelder — Bernoulli-Ereignis",
      dist:"Bernoulli(p) × LogNormal(Bußgeldhöhe)",
      warum:`DSGVO-Verstöße sind seltene, diskrete Ereignisse. Das Eintreten wird als Bernoulli-Prozess modelliert (jährliche Eintrittswahrscheinlichkeit). Die Bußgeldhöhe folgt bei KMU empirisch einer Log-Normal-Verteilung (DSB-Statistiken 2019–2024). Die gesetzliche Obergrenze (4% des weltweiten Jahresumsatzes, Art. 83 DSGVO) wird als harter Cap implementiert.`,
      formel:"Schaden = Bernoulli(p) · min(LN(μ,CV), 0.04·Umsatz)",
      params:"p = Jahreswahrscheinlichkeit eines Verstoßes · μ = Erwartetes Bußgeld",
      quelle:"Art. 83 DSGVO · EDPB Enforcement Statistics · Datenschutzkonferenz (DSK)",
    },
    {
      title:"Gauß-Copula — Korrelationsstruktur",
      dist:"Gauß-Copula mit Cholesky-Zerlegung",
      warum:`Risikovariablen sind nicht unabhängig: In einer Rezession fällt gleichzeitig der Umsatz (negativ) und steigen Forderungsausfälle (positiv korreliert). Würde man Unabhängigkeit annehmen, würde man Gleichzeitigkeitseffekte (Tail-Dependence) systematisch unterschätzen — ein fataler Fehler bei der Beurteilung von Extremszenarien. Die Gauß-Copula modelliert diese Abhängigkeitsstruktur getrennt von den Randverteilungen.`,
      formel:"U = Φ(L·Z) · L = Cholesky(Σ) · Σ = Korrelationsmatrix",
      params:"ρ(Umsatz,Diesel) · ρ(Umsatz,Ausfall) · ρ(Diesel,Ausfall)",
      quelle:"Embrechts, McNeil & Straumann (2002), Correlation and Dependence in Risk Management",
    },
  ];

  return (
    <>
      <style>{GFONT}{`
        * { box-sizing:border-box; margin:0; padding:0; }
        body { background:${C.bg}; }
        input::-webkit-outer-spin-button,input::-webkit-inner-spin-button{-webkit-appearance:none;}
        input[type=number]{-moz-appearance:textfield;}
        ::selection{background:${C.brass3}44;}
      `}</style>

      {/* ════ HEADER ════ */}
      <div style={{background:C.ink,color:C.bg2,padding:"0 32px"}}>
        <div style={{maxWidth:1100,margin:"0 auto",padding:"28px 0 24px"}}>
          <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:20,flexWrap:"wrap"}}>
            <div>
              <div style={{fontFamily:MONO,fontSize:10,color:C.brass3,letterSpacing:3,marginBottom:8}}>
                §1 StaRUG · KRISENFRÜHERKENNUNG · ÖFFENTLICHE DEMONSTRATION
              </div>
              <h1 style={{fontFamily:DISPLAY,fontSize:32,fontWeight:600,lineHeight:1.2,color:C.bg,marginBottom:8}}>
                Krisenfrüherkennung<br/>für Transportbetriebe
              </h1>
              <p style={{fontFamily:SERIF,fontSize:14,color:"#9090A8",lineHeight:1.6,maxWidth:560}}>
                Fortlaufende Überwachung bestandsgefährdender Entwicklungen nach §1 StaRUG.
                Mathematisch nachvollziehbar, überprüfbar und gerichtsfest dokumentiert.
              </p>
            </div>
            <div style={{background:"#ffffff08",border:`1px solid ${C.brass}44`,borderRadius:4,padding:"16px 20px",minWidth:280,maxWidth:320}}>
              <div style={{fontFamily:MONO,fontSize:9,color:C.brass3,letterSpacing:2,marginBottom:8}}>HAFTUNGSAUSSCHLUSS</div>
              <p style={{fontFamily:SERIF,fontSize:11,color:"#9090A8",lineHeight:1.6,fontStyle:"italic"}}>
                Dieses Werkzeug stellt keine Beratung dar. Es unterstützt die Geschäftsleitung bei der
                fortlaufenden Überwachung bestandsgefährdender Entwicklungen gemäß §1 StaRUG.
                Die Eingabe und Prüfung aller Parameter liegt ausschließlich beim Anwender.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ════ NAV ════ */}
      <div style={{background:C.bg2,borderBottom:`1px solid ${C.rule}`,position:"sticky",top:0,zIndex:100,boxShadow:`0 2px 8px ${C.shadow}`}}>
        <div style={{maxWidth:1100,margin:"0 auto",padding:"10px 32px",display:"flex",gap:8,flexWrap:"wrap"}}>
          <SectionBtn id="konfigurator" label="1 · Risiko-Konfigurator"/>
          <SectionBtn id="methodik"     label="2 · Methodische Grundlagen"/>
          <SectionBtn id="simulation"   label="3 · Parameter & Simulation"/>
          <SectionBtn id="ergebnis"     label="4 · Ergebnis & Gutachten"/>
        </div>
      </div>

      <div style={{maxWidth:1100,margin:"0 auto",padding:"32px 32px 80px"}}>

        {/* ════ ABSCHNITT 1: KONFIGURATOR ════ */}
        {section==="konfigurator"&&(
          <div>
            <div style={{marginBottom:28}}>
              <h2 style={{fontFamily:DISPLAY,fontSize:24,color:C.ink,marginBottom:8}}>Risiko-Konfigurator</h2>
              <p style={{fontFamily:SERIF,fontSize:14,color:C.ink2,lineHeight:1.7,maxWidth:720}}>
                Wählen Sie die Risikokategorien, die in Ihre Simulation eingehen sollen.
                Jede <strong>Deaktivierung</strong> wird mit Zeitstempel protokolliert und erscheint im Gutachten —
                die Verantwortung für bewusst ausgeblendete Risiken liegt beim Mandanten.
              </p>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(320px,1fr))",gap:12,marginBottom:28}}>
              {RISK_CATS.map(cat=>{
                const isOn = active[cat.id];
                return(
                  <div key={cat.id} onClick={()=>toggleCat(cat.id)} style={{
                    background: isOn?C.bg:C.bg3,
                    border:`1px solid ${isOn?C.brass+"66":C.rule}`,
                    borderRadius:4,padding:"14px 16px",
                    cursor:cat.pflicht?"default":"pointer",
                    opacity:isOn?1:0.6,
                    transition:"all 0.2s",
                    position:"relative",
                    boxShadow:isOn?`0 2px 8px ${C.shadow}`:"none",
                  }}>
                    {cat.pflicht&&(
                      <div style={{position:"absolute",top:8,right:10,fontFamily:MONO,fontSize:9,
                        color:C.brass,letterSpacing:1}}>PFLICHTFELD</div>
                    )}
                    <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:6}}>
                      <div style={{
                        width:20,height:20,borderRadius:2,flexShrink:0,
                        background:isOn?C.brass:C.bg3,
                        border:`2px solid ${isOn?C.brass:C.rule}`,
                        display:"flex",alignItems:"center",justifyContent:"center",
                        color:"white",fontSize:12,fontWeight:700,
                      }}>{isOn?"✓":""}</div>
                      <span style={{fontFamily:SERIF,fontWeight:600,fontSize:14,color:C.ink}}>{cat.label}</span>
                    </div>
                    <p style={{fontFamily:SERIF,fontSize:12,color:C.ink2,lineHeight:1.5,marginBottom:6}}>{cat.desc}</p>
                    <Pill>{cat.methode}</Pill>
                  </div>
                );
              })}
            </div>

            {/* Protokoll */}
            {deaktLog.length>0&&(
              <div style={{background:"#FFF8EE",border:`1px solid ${C.orange}44`,borderRadius:4,padding:16}}>
                <div style={{fontFamily:MONO,fontSize:10,color:C.orange,letterSpacing:2,marginBottom:10}}>
                  PROTOKOLL DEAKTIVIERTER RISIKEN
                </div>
                {deaktLog.map((e,i)=>(
                  <div key={i} style={{display:"flex",gap:16,padding:"6px 0",borderBottom:`1px solid ${C.rule}`,
                    fontFamily:MONO,fontSize:11,color:C.ink2}}>
                    <span style={{color:C.ink3,minWidth:130}}>{e.ts}</span>
                    <span style={{color:C.orange,fontWeight:500}}>{e.label}</span>
                    <span style={{color:C.ink3}}>{e.note}</span>
                  </div>
                ))}
                <p style={{fontFamily:SERIF,fontSize:11,color:C.ink3,marginTop:10,fontStyle:"italic"}}>
                  Diese Dokumentation erscheint im erzeugten Gutachten. Der Mandant trägt die Verantwortung
                  für die bewusste Nicht-Berücksichtigung dieser Risikokategorien.
                </p>
              </div>
            )}

            <div style={{marginTop:24,textAlign:"right"}}>
              <button onClick={()=>setSection("methodik")} style={{
                fontFamily:SERIF,fontSize:14,padding:"10px 28px",
                background:C.ink,color:C.bg2,border:"none",borderRadius:2,cursor:"pointer"
              }}>Weiter: Methodische Grundlagen →</button>
            </div>
          </div>
        )}

        {/* ════ ABSCHNITT 2: METHODIK ════ */}
        {section==="methodik"&&(
          <div>
            <div style={{marginBottom:28}}>
              <h2 style={{fontFamily:DISPLAY,fontSize:24,color:C.ink,marginBottom:8}}>Methodische Grundlagen</h2>
              <p style={{fontFamily:SERIF,fontSize:14,color:C.ink2,lineHeight:1.7,maxWidth:720}}>
                Die Glaubwürdigkeit dieses Systems beruht auf vollständiger Transparenz.
                Jede Verteilungsannahme ist wissenschaftlich begründet und durch Fachliteratur belegt.
                Klicken Sie auf eine Kategorie für die vollständige Dokumentation.
              </p>
            </div>

            {/* Monte Carlo Erklärung */}
            <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:20,marginBottom:20}}>
              <div style={{fontFamily:MONO,fontSize:10,color:C.brass,letterSpacing:2,marginBottom:10}}>
                WAS IST EINE MONTE-CARLO-SIMULATION?
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
                <div>
                  <p style={{fontFamily:SERIF,fontSize:13,color:C.ink2,lineHeight:1.7}}>
                    Anstatt einen einzigen Zukunftspfad zu berechnen, wird die wirtschaftliche Entwicklung
                    <strong> {N(params.n_sim)}-mal</strong> simuliert — jedes Mal mit zufällig gezogenen
                    Werten aus den kalibrierten Verteilungen.
                  </p>
                  <p style={{fontFamily:SERIF,fontSize:13,color:C.ink2,lineHeight:1.7,marginTop:10}}>
                    Das Ergebnis ist keine Punktschätzung (<em>"Die Firma macht 200.000 € Gewinn"</em>),
                    sondern eine <strong>vollständige Wahrscheinlichkeitsverteilung</strong> aller möglichen
                    Zukunftsszenarien.
                  </p>
                </div>
                <div style={{fontFamily:MONO,fontSize:11,color:C.ink3,background:C.bg3,padding:14,borderRadius:3}}>
                  <div style={{color:C.brass,marginBottom:6}}>// Pseudocode</div>
                  <div>for s in 1..{N(params.n_sim)}:</div>
                  <div style={{paddingLeft:16}}>Umsatz = LN.sample(μ, σ)</div>
                  <div style={{paddingLeft:16}}>Diesel = LN.sample(μ·0.22, σ)</div>
                  <div style={{paddingLeft:16}}>Ausfälle = CP.sample(λ, μ_x)</div>
                  <div style={{paddingLeft:16}}>CF = Umsatz − Kosten</div>
                  <div style={{paddingLeft:16}}>if EK &lt; 0: insolvent++</div>
                  <div style={{marginTop:6,color:C.green}}>P(Insolvenz) = insolvent / {N(params.n_sim)}</div>
                </div>
              </div>
            </div>

            {/* Verteilungs-Akkordeon */}
            {METHODIK.map((m,i)=>(
              <div key={i} style={{marginBottom:8,border:`1px solid ${expandMeth===i?C.brass+"66":C.rule}`,
                borderRadius:4,overflow:"hidden",background:expandMeth===i?C.bg:C.bg2}}>
                <div onClick={()=>setExpandMeth(expandMeth===i?null:i)}
                  style={{padding:"14px 18px",cursor:"pointer",display:"flex",
                    alignItems:"center",justifyContent:"space-between"}}>
                  <div>
                    <span style={{fontFamily:SERIF,fontWeight:600,fontSize:14,color:C.ink,marginRight:12}}>
                      {m.title}
                    </span>
                    <Pill>{m.dist}</Pill>
                  </div>
                  <span style={{fontFamily:MONO,fontSize:14,color:C.brass,marginLeft:10}}>
                    {expandMeth===i?"▲":"▼"}
                  </span>
                </div>
                {expandMeth===i&&(
                  <div style={{padding:"0 18px 18px",borderTop:`1px solid ${C.rule}`}}>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20,marginTop:14}}>
                      <div>
                        <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:6}}>BEGRÜNDUNG</div>
                        <p style={{fontFamily:SERIF,fontSize:13,color:C.ink2,lineHeight:1.7}}>{m.warum}</p>
                        <div style={{marginTop:12,fontFamily:MONO,fontSize:9,color:C.ink3,letterSpacing:1}}>QUELLEN</div>
                        <p style={{fontFamily:SERIF,fontSize:11,color:C.ink3,fontStyle:"italic",marginTop:4}}>{m.quelle}</p>
                      </div>
                      <div>
                        <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:6}}>FORMEL</div>
                        <div style={{fontFamily:MONO,fontSize:12,color:C.ink,background:C.bg3,
                          padding:12,borderRadius:3,lineHeight:1.8}}>{m.formel}</div>
                        <div style={{marginTop:12,fontFamily:MONO,fontSize:9,color:C.ink3,letterSpacing:1}}>PARAMETER</div>
                        <p style={{fontFamily:SERIF,fontSize:12,color:C.ink2,marginTop:4,lineHeight:1.6}}>{m.params}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}

            <div style={{marginTop:24,textAlign:"right"}}>
              <button onClick={()=>setSection("simulation")} style={{
                fontFamily:SERIF,fontSize:14,padding:"10px 28px",
                background:C.ink,color:C.bg2,border:"none",borderRadius:2,cursor:"pointer"
              }}>Weiter: Parameter & Simulation →</button>
            </div>
          </div>
        )}

        {/* ════ ABSCHNITT 3: PARAMETER ════ */}
        {section==="simulation"&&(
          <div>
            <div style={{marginBottom:24}}>
              <h2 style={{fontFamily:DISPLAY,fontSize:24,color:C.ink,marginBottom:8}}>Parameter & Simulation</h2>
              <p style={{fontFamily:SERIF,fontSize:14,color:C.ink2,lineHeight:1.7,maxWidth:720}}>
                Passen Sie die Modellparameter an die tatsächliche Unternehmensstruktur an.
                Nur aktivierte Risikokategorien werden berücksichtigt.
                Aktive Kategorien: {Object.entries(active).filter(([,v])=>v).map(([k])=>RISK_CATS.find(c=>c.id===k)?.label).join(" · ")}
              </p>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:16}}>

              {active.umsatz&&(
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>UMSATZ</div>
                  <NumInput label="Jahresumsatz (Ø)" k="umsatz_mean" step={50000} hint="μ der Log-Normal"/>
                  <NumInput label="Variationskoeffizient" k="umsatz_cv" unit="—" step={0.01} min={0.01} hint="CV 0.10–0.30 typisch"/>
                  <NumInput label="Sprungwahrscheinlichkeit" k="umsatz_jump_prob" unit="—" step={0.01} hint="Konjunkturschock p.a."/>
                </div>
              )}

              {active.diesel&&(
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>ENERGIEKOSTEN</div>
                  <NumInput label="Dieselanteil am Umsatz" k="diesel_anteil" unit="—" step={0.01} hint="Ø 0.20–0.28"/>
                  <NumInput label="Variationskoeffizient" k="diesel_cv" unit="—" step={0.01} hint="Spotmarkt: 0.20–0.35"/>
                  <NumInput label="ρ(Umsatz, Diesel)" k="rho_ud" unit="—" step={0.05} min={-0.9} max={0.9} hint="Copula-Korrelation"/>
                </div>
              )}

              {active.personal&&(
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>PERSONAL</div>
                  <NumInput label="Personalanteil am Umsatz" k="personal_anteil" unit="—" step={0.01}/>
                  <NumInput label="Variationskoeffizient" k="personal_cv" unit="—" step={0.005} hint="Tariflöhne: 0.03–0.08"/>
                  <NumInput label="Mautanteil am Umsatz" k="maut_anteil" unit="—" step={0.005}/>
                </div>
              )}

              {active.forderung&&(
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>FORDERUNGSAUSFÄLLE</div>
                  <NumInput label="Ausfälle/Jahr (λ)" k="ausfall_lambda" unit="#" step={0.5} hint="Poisson-Parameter"/>
                  <NumInput label="Ø Einzelschaden" k="ausfall_mean_single" step={1000} hint="Log-Normal Erwartungswert"/>
                  <NumInput label="CV Einzelschaden" k="ausfall_cv_single" unit="—" step={0.1} hint="1.5–2.5 bei KMU"/>
                  <NumInput label="ρ(Umsatz, Ausfall)" k="rho_ua" unit="—" step={0.05} min={-0.9} max={0.9} hint="Rezession-Kopplung"/>
                </div>
              )}

              {active.hgb&&(
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>HGB §407–450 / CMR</div>
                  <NumInput label="Schadenfälle/Jahr (λ)" k="hgb_lambda" unit="#" step={0.5}/>
                  <NumInput label="Ø Schadenhöhe" k="hgb_mean_schaden" step={1000}/>
                </div>
              )}

              {active.dsgvo&&(
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>DSGVO-BUSSGELDER</div>
                  <NumInput label="Jahreswahrsch. Verstoß" k="dsgvo_prob" unit="—" step={0.01} min={0} max={0.3}/>
                  <NumInput label="Ø Bußgeld" k="dsgvo_mean_bussgeld" step={1000} hint="Cap: 4% Jahresumsatz"/>
                </div>
              )}

              {active.versicherung&&(
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>VERSICHERUNG</div>
                  <NumInput label="Prob. Leistungsverweigerung" k="vers_prob" unit="—" step={0.01}/>
                  <NumInput label="Ø Eigenanteil" k="vers_mean_schaden" step={1000}/>
                </div>
              )}

              {(active.iso||active.diskriminierung)&&(
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>ISO / AGG</div>
                  {active.iso&&<><NumInput label="Prob. ISO-Verstoß" k="iso_prob" unit="—" step={0.01}/><NumInput label="Ø Kosten" k="iso_mean_kosten" step={1000}/></>}
                  {active.diskriminierung&&<><NumInput label="Prob. AGG-Verstoß" k="agg_prob" unit="—" step={0.01}/><NumInput label="Ø Schadensersatz" k="agg_mean_schaden" step={1000}/></>}
                </div>
              )}

              {/* Bilanz */}
              <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>BILANZ & FINANZIERUNG</div>
                <NumInput label="Eigenkapital (Start)" k="eigenkapital" step={10000}/>
                <NumInput label="Fremdkapital" k="schulden" step={50000}/>
                <NumInput label="Zinssatz" k="zinssatz" unit="—" step={0.0025}/>
                <NumInput label="Tilgung p.a." k="tilgung" step={10000}/>
                <NumInput label="Fixkosten p.a." k="fix_kosten" step={10000}/>
              </div>

              {/* Simulation */}
              <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>SIMULATION</div>
                <NumInput label="Simulationsläufe" k="n_sim" unit="#" step={1000} min={1000} max={20000} hint="Empfehlung: ≥ 8.000"/>
                <NumInput label="Zeithorizont" k="n_jahre" unit="a" step={1} min={1} max={5} hint="§1 StaRUG: mind. 2 Jahre"/>
              </div>
            </div>

            <div style={{marginTop:28,display:"flex",justifyContent:"center"}}>
              <button onClick={runSim} disabled={running} style={{
                fontFamily:DISPLAY,fontSize:16,padding:"14px 48px",
                background:running?C.bg3:C.ink,color:running?C.ink3:C.bg2,
                border:`2px solid ${running?C.rule:C.ink}`,borderRadius:3,
                cursor:running?"not-allowed":"pointer",letterSpacing:1,
                boxShadow:running?"none":`0 4px 16px ${C.shadow}`,
              }}>
                {running?`⟳ Simuliere ${N(params.n_sim)} Szenarien …`:`Monte Carlo starten  ·  ${N(params.n_sim)} Läufe · ${params.n_jahre} Jahre`}
              </button>
            </div>
          </div>
        )}

        {/* ════ ABSCHNITT 4: ERGEBNIS ════ */}
        {section==="ergebnis"&&(
          result?(
            <div>
              {/* Gutachten-Header */}
              <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:24,marginBottom:20}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:16}}>
                  <div>
                    <div style={{fontFamily:MONO,fontSize:9,color:C.ink3,letterSpacing:2,marginBottom:6}}>
                      ERGEBNIS DER KRISENFRÜHERKENNUNG NACH §1 STARUG
                    </div>
                    <div style={{fontFamily:DISPLAY,fontSize:22,color:C.ink,marginBottom:4}}>
                      Überwachung bestandsgefährdender Entwicklungen · Transportbranche
                    </div>
                    <div style={{fontFamily:MONO,fontSize:11,color:C.ink3}}>
                      Erstellt: {result.ts} · Simulationen: {N(result.n_sim)} · Zeithorizont: {params.n_jahre} Jahre
                    </div>
                    <div style={{fontFamily:MONO,fontSize:11,color:C.ink3,marginTop:2}}>
                      Aktive Risikokategorien: {result.aktiveRisiken.map(k=>RISK_CATS.find(c=>c.id===k)?.label).join(" · ")}
                    </div>
                  </div>
                  {/* Bewertung */}
                  <div style={{textAlign:"center",background:am.c+"12",border:`2px solid ${am.c}`,
                    borderRadius:4,padding:"16px 24px",minWidth:200}}>
                    <div style={{fontFamily:MONO,fontSize:9,color:am.c,letterSpacing:3,marginBottom:4}}>
                      STUFE {am.stufe} · {am.label}
                    </div>
                    <div style={{fontFamily:DISPLAY,fontSize:40,fontWeight:700,color:am.c,lineHeight:1}}>
                      {PCT(result.prob)}
                    </div>
                    <div style={{fontFamily:SERIF,fontSize:10,color:C.ink3,marginTop:4}}>
                      Wahrscheinlichkeit einer Bestandsgefährdung
                    </div>
                    <div style={{fontFamily:SERIF,fontSize:11,color:am.c,marginTop:8,fontStyle:"italic"}}>
                      {am.text}
                    </div>
                  </div>
                </div>
              </div>

              {/* KPI-Zeile */}
              <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:10,marginBottom:20}}>
                {[
                  ["P5 · Worst Case",result.p5,C.red],
                  ["P25",result.p25,C.orange],
                  ["Median",result.p50,C.ink],
                  ["P75",result.p75,C.green2],
                  ["P95 · Best Case",result.p95,C.green],
                ].map(([l,v,c])=>(
                  <div key={l} style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:"12px 10px",textAlign:"center"}}>
                    <div style={{fontFamily:MONO,fontSize:9,color:C.ink3,letterSpacing:1,marginBottom:6}}>{l}</div>
                    <div style={{fontFamily:DISPLAY,fontSize:16,fontWeight:600,color:c}}>{EUR(v)}</div>
                    <div style={{fontFamily:MONO,fontSize:9,color:C.ink3,marginTop:2}}>Cashflow p.a.</div>
                  </div>
                ))}
              </div>

              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:16}}>
                {/* Histogramm */}
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>
                    CASHFLOW-VERTEILUNG · JAHR {params.n_jahre}
                  </div>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={result.hist_data} margin={{top:0,right:0,left:0,bottom:0}}>
                      <CartesianGrid strokeDasharray="2 4" stroke={C.rule}/>
                      <XAxis dataKey="x" tickFormatter={v=>`${(v/1000).toFixed(0)}k`}
                        tick={{fontSize:9,fill:C.ink3,fontFamily:MONO}}/>
                      <YAxis tick={{fontSize:9,fill:C.ink3,fontFamily:MONO}}/>
                      <Tooltip labelFormatter={v=>`CF ≈ ${EUR(v)}`}
                        formatter={v=>[`${v} Szenarien`,"Häufigkeit"]}
                        contentStyle={{background:C.bg,border:`1px solid ${C.rule}`,fontFamily:MONO,fontSize:10}}/>
                      <ReferenceLine x={0} stroke={C.red2} strokeDasharray="4 4"/>
                      <Bar dataKey="cnt" radius={[1,1,0,0]}>
                        {result.hist_data.map((d,i)=>(
                          <Cell key={i} fill={d.x<0?C.red+"55":C.green+"66"}/>
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.ink3,textAlign:"center",marginTop:4}}>
                    Rot: negativer Cashflow · Grün: positiv · Trennlinie bei CF=0
                  </div>
                </div>

                {/* Trend */}
                <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>
                    CASHFLOW-BAND · {params.n_jahre} JAHRE (P5 · P25 · MEDIAN · P75 · P95)
                  </div>
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={result.trend} margin={{top:0,right:10,left:0,bottom:0}}>
                      <CartesianGrid strokeDasharray="2 4" stroke={C.rule}/>
                      <XAxis dataKey="jahr" tick={{fontSize:10,fill:C.ink3,fontFamily:MONO}}/>
                      <YAxis tickFormatter={v=>`${(v/1000).toFixed(0)}k`} tick={{fontSize:9,fill:C.ink3,fontFamily:MONO}}/>
                      <Tooltip formatter={v=>[EUR(v)]}
                        contentStyle={{background:C.bg,border:`1px solid ${C.rule}`,fontFamily:MONO,fontSize:10}}/>
                      <ReferenceLine y={0} stroke={C.red2} strokeDasharray="4 4"/>
                      <Line dataKey="p95" stroke={C.green+"66"} strokeWidth={1} dot={false} name="P95"/>
                      <Line dataKey="p75" stroke={C.green2} strokeWidth={1} dot={false} strokeDasharray="4 2" name="P75"/>
                      <Line dataKey="median" stroke={C.ink} strokeWidth={2.5} dot={{r:4,fill:C.ink}} name="Median"/>
                      <Line dataKey="p25" stroke={C.orange} strokeWidth={1} dot={false} strokeDasharray="4 2" name="P25"/>
                      <Line dataKey="p5" stroke={C.red+"88"} strokeWidth={1} dot={false} name="P5"/>
                      <Legend wrapperStyle={{fontSize:10,fontFamily:MONO,color:C.ink3}}/>
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Deaktivierte Risiken im Gutachten */}
              {result.deaktiviert.length>0&&(
                <div style={{background:"#FFF8EE",border:`1px solid ${C.orange}55`,borderRadius:4,padding:16,marginBottom:16}}>
                  <div style={{fontFamily:MONO,fontSize:9,color:C.orange,letterSpacing:2,marginBottom:10}}>
                    HINWEIS · VOM ANWENDER AUSGESCHLOSSENE ENTWICKLUNGEN
                  </div>
                  <p style={{fontFamily:SERIF,fontSize:12,color:C.ink2,lineHeight:1.6,marginBottom:10}}>
                    Die folgenden Risikokategorien wurden durch den Mandanten ausdrücklich deaktiviert und
                    sind nicht Bestandteil dieser Simulation. Die Verantwortung für diese Entscheidung
                    liegt ausschließlich beim Mandanten.
                  </p>
                  {result.deaktiviert.map((e,i)=>(
                    <div key={i} style={{display:"flex",gap:16,fontFamily:MONO,fontSize:11,
                      color:C.ink3,padding:"4px 0",borderBottom:`1px solid ${C.rule}`}}>
                      <span style={{minWidth:140,color:C.orange}}>{e.ts}</span>
                      <span style={{fontWeight:500,color:C.ink2,minWidth:200}}>{e.label}</span>
                      <span>{e.note}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Methodischer Nachweis */}
              <div style={{background:C.bg2,border:`1px solid ${C.rule}`,borderRadius:4,padding:16}}>
                <div style={{fontFamily:MONO,fontSize:9,color:C.brass,letterSpacing:2,marginBottom:12}}>
                  METHODISCHER NACHWEIS (§1 STARUG)
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
                  {[
                    ["Umsatzmodell","Log-Normal + Bernoulli-Sprung · Aitchison & Brown (1957)"],
                    ["Energiekosten","Log-Normal via Gauß-Copula · Pindyck (2004)"],
                    ["Forderungsausfälle","Compound-Poisson × Log-Normal · Klugman et al. (2012)"],
                    ["Korrelationsstruktur","Gauß-Copula + Cholesky · Embrechts, McNeil (2002)"],
                    ["Numerik","Box-Muller · Acklam-Approximation Φ⁻¹"],
                    ["Konvergenz",`${N(result.n_sim)} Läufe · σ_P ≈ ${PCT1(Math.sqrt(result.prob*(1-result.prob)/result.n_sim))}`],
                  ].map(([k,v])=>(
                    <div key={k} style={{display:"flex",gap:12,padding:"6px 0",borderBottom:`1px solid ${C.rule}`}}>
                      <span style={{fontFamily:MONO,fontSize:10,color:C.ink3,minWidth:140}}>{k}</span>
                      <span style={{fontFamily:SERIF,fontSize:12,color:C.ink2}}>{v}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Erneut simulieren */}
              <div style={{marginTop:20,display:"flex",gap:10,justifyContent:"center"}}>
                <button onClick={()=>setSection("simulation")} style={{
                  fontFamily:SERIF,fontSize:13,padding:"9px 24px",
                  background:C.bg2,color:C.ink2,border:`1px solid ${C.rule}`,borderRadius:2,cursor:"pointer"
                }}>← Parameter ändern</button>
                <button onClick={runSim} style={{
                  fontFamily:SERIF,fontSize:13,padding:"9px 24px",
                  background:C.ink,color:C.bg2,border:"none",borderRadius:2,cursor:"pointer"
                }}>↻ Neu simulieren</button>
              </div>
            </div>
          ):(
            <div style={{textAlign:"center",padding:"80px 0"}}>
              <div style={{fontFamily:DISPLAY,fontSize:20,color:C.ink2,marginBottom:12}}>
                Noch kein Ergebnis vorhanden
              </div>
              <p style={{fontFamily:SERIF,fontSize:14,color:C.ink3,marginBottom:20}}>
                Konfigurieren Sie Risiken, prüfen Sie die Methodik und starten Sie die Simulation.
              </p>
              <button onClick={()=>setSection("konfigurator")} style={{
                fontFamily:SERIF,fontSize:14,padding:"10px 28px",
                background:C.ink,color:C.bg2,border:"none",borderRadius:2,cursor:"pointer"
              }}>Zum Konfigurator →</button>
            </div>
          )
        )}
      </div>

      {/* Footer */}
      <div style={{background:C.ink,color:"#5A5A72",padding:"20px 32px",textAlign:"center",
        fontFamily:MONO,fontSize:10,letterSpacing:1}}>
        RISIKOFRÜHERKENNUNGSSYSTEM · §1 STARUG · METHODISCH ÜBERPRÜFBAR · KEIN BERATUNGSPRODUKT
        · DIE PARAMETERKONFIGURATION LIEGT IN DER VERANTWORTUNG DES MANDANTEN
      </div>
    </>
  );
}
