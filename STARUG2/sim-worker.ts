/* ═══════════════════════════════════════════════════════════════
   Web Worker für Monte-Carlo-Simulation
   Läuft im Hintergrund — blockiert nicht den Browser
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
function sampleLN(mean: number, cv: number): number {
  const s2=Math.log(1+cv*cv), mu=Math.log(mean)-s2/2;
  return Math.exp(mu+Math.sqrt(s2)*stdNormal());
}
function samplePoisson(lam: number): number {
  const L=Math.exp(-lam); let k=0, p=1;
  do{ k++; p*=Math.random(); }while(p>L);
  return k-1;
}
function cholesky3(r12: number, r13: number, r23: number): number[][] {
  const L=[[1,0,0],[r12,Math.sqrt(1-r12*r12),0],[0,0,1]];
  L[2][0]=r13; L[2][1]=(r23-r13*r12)/L[1][1];
  L[2][2]=Math.sqrt(Math.max(0,1-L[2][0]**2-L[2][1]**2));
  return L;
}
function gaussCopula3(L: number[][]): number[] {
  const z=[stdNormal(),stdNormal(),stdNormal()];
  return [
    normCDF(L[0][0]*z[0]),
    normCDF(L[1][0]*z[0]+L[1][1]*z[1]),
    normCDF(L[2][0]*z[0]+L[2][1]*z[1]+L[2][2]*z[2]),
  ];
}

/* ── Worker Message Handler ── */
self.onmessage = (e: MessageEvent) => {
  const { params: p, active } = e.data;
  const L = cholesky3(p.rho_ud, p.rho_ua, p.rho_da);
  let gefaehrdet = 0; // Szenarien mit Überschuldung ODER Zahlungsunfähigkeit
  const totalWeeks = p.n_jahre * 52;
  const cf_end: (number|null)[] = [];
  // Wochendaten
  const wochenCF: (number|null)[][] = Array.from({length:totalWeeks},()=>[]); // Ertragsvorschau
  const wochenRV: (number|null)[][] = Array.from({length:totalWeeks},()=>[]); // Reinvermögen (§19 InsO)
  const wochenZM: (number|null)[][] = Array.from({length:totalWeeks},()=>[]); // Zahlungsmittelbestand (§17 InsO)
  const ueberschuldungWoche: number[] = [];     // §19 InsO: Reinvermögen < 0
  const zahlungsunfaehigWoche: number[] = [];   // §17 InsO: Zahlungsmittel < 0
  const REPORT_INTERVAL = Math.max(1000, Math.floor(p.n_sim / 50));

  for (let s = 0; s < p.n_sim; s++) {
    if (s > 0 && s % REPORT_INTERVAL === 0) {
      self.postMessage({ type: "progress", done: s, total: p.n_sim });
    }

    // Reinvermögen = Vermögen (Aktiva) − Verbindlichkeiten
    // Startwert: Eigenkapital (= Aktiva − Verbindlichkeiten bei Gründung/Start)
    let reinvermoegen = p.eigenkapital;
    let fk = p.schulden;
    // Zahlungsmittelbestand: verfügbare liquide Mittel
    // Startwert: Eigenkapital als anfängliche Liquidität (vereinfacht)
    let zahlungsmittel = p.eigenkapital;
    let bankrott = false;
    let istUeberschuldet = false;
    let istZahlungsunfaehig = false;
    let cumCashflow = 0;

    for (let j = 0; j < p.n_jahre; j++) {
      if (bankrott) {
        for (let w = 0; w < 52; w++) {
          wochenCF[j*52+w].push(null);
          wochenRV[j*52+w].push(null);
          wochenZM[j*52+w].push(null);
        }
        continue;
      }
      const [u_u, u_d, u_a] = gaussCopula3(L);
      let umsatzJahr = lognInv(u_u, p.umsatz_mean, p.umsatz_cv);
      if (active.umsatz && Math.random() < p.umsatz_jump_prob)
        umsatzJahr *= (1 - Math.min(0.6, sampleLN(p.umsatz_jump_size, 0.4)));
      umsatzJahr = Math.max(0, umsatzJahr);

      const dieselJahr   = active.diesel   ? lognInv(u_d, umsatzJahr*p.diesel_anteil, p.diesel_cv) : umsatzJahr*p.diesel_anteil;
      const personalJahr = active.personal ? Math.max(0, umsatzJahr*p.personal_anteil*(1+p.personal_cv*stdNormal())) : umsatzJahr*p.personal_anteil;
      let ausfallJahr = 0;
      if (active.forderung) {
        const lam = p.ausfall_lambda*(1+2*(1-u_a));
        const n = samplePoisson(lam);
        for (let i=0;i<n;i++) ausfallJahr += sampleLN(p.ausfall_mean_single, p.ausfall_cv_single);
        ausfallJahr = Math.min(ausfallJahr, umsatzJahr*0.2);
      }
      let hgbJahr = 0;
      if (active.hgb) {
        const n = samplePoisson(p.hgb_lambda);
        for (let i=0;i<n;i++) hgbJahr += sampleLN(p.hgb_mean_schaden, 1.5);
        hgbJahr = Math.min(hgbJahr, umsatzJahr*0.1);
      }
      const dsgvoJahr = active.dsgvo && Math.random()<p.dsgvo_prob ? Math.min(sampleLN(p.dsgvo_mean_bussgeld,1.2), umsatzJahr*0.04) : 0;
      const isoJahr   = active.iso && Math.random()<p.iso_prob ? sampleLN(p.iso_mean_kosten,0.8) : 0;
      const versJahr  = active.versicherung && Math.random()<p.vers_prob ? sampleLN(p.vers_mean_schaden,1.4) : 0;
      const aggJahr   = active.diskriminierung && Math.random()<p.agg_prob ? sampleLN(p.agg_mean_schaden,0.9) : 0;
      const zinsenJahr = fk*p.zinssatz, tilgungJahr = Math.min(p.tilgung, fk);
      const kostenJahr = dieselJahr+personalJahr+umsatzJahr*p.maut_anteil+p.fix_kosten+ausfallJahr+hgbJahr+dsgvoJahr+isoJahr+versJahr+aggJahr+zinsenJahr;
      const ebitJahr = umsatzJahr-kostenJahr;
      const cashflowJahr = ebitJahr-tilgungJahr;

      // Auf 52 Wochen verteilen
      for (let w = 0; w < 52; w++) {
        const wochenFaktor = 1 + 0.03 * stdNormal();
        const cfWoche = (cashflowJahr / 52) * wochenFaktor;
        const ebitWoche = (ebitJahr / 52) * wochenFaktor;
        const tilgungWoche = tilgungJahr / 52;

        cumCashflow += cfWoche;
        // Reinvermögen: steigt/sinkt mit Ertrag (EBIT), Tilgung ändert nichts (Aktiva+Passiva sinken gleich)
        reinvermoegen += ebitWoche;
        // Zahlungsmittel: Cashflow nach allem (inkl. Tilgung)
        zahlungsmittel += cfWoche;
        fk = Math.max(0, fk - tilgungWoche);

        wochenCF[j*52+w].push(cumCashflow);
        wochenRV[j*52+w].push(reinvermoegen);
        wochenZM[j*52+w].push(zahlungsmittel);

        // §19 InsO: Überschuldung (Reinvermögen < 0)
        if (!istUeberschuldet && reinvermoegen < 0) {
          istUeberschuldet = true;
          ueberschuldungWoche.push(j*52+w);
        }
        // §17 InsO: Zahlungsunfähigkeit (Zahlungsmittel < 0)
        if (!istZahlungsunfaehig && zahlungsmittel < 0) {
          istZahlungsunfaehig = true;
          zahlungsunfaehigWoche.push(j*52+w);
        }

        // Bestandsgefährdung: eines von beiden reicht
        if (!bankrott && (reinvermoegen < 0 || zahlungsmittel < 0)) {
          bankrott = true;
          gefaehrdet++;
          for (let ww = w+1; ww < 52; ww++) {
            wochenCF[j*52+ww].push(null);
            wochenRV[j*52+ww].push(null);
            wochenZM[j*52+ww].push(null);
          }
          for (let jj = j+1; jj < p.n_jahre; jj++)
            for (let ww = 0; ww < 52; ww++) {
              wochenCF[jj*52+ww].push(null);
              wochenRV[jj*52+ww].push(null);
              wochenZM[jj*52+ww].push(null);
            }
          break;
        }
      }
      if (bankrott) break;
    }
    cf_end.push(bankrott ? null : cumCashflow);
  }

  // Histogramm
  const valid = (cf_end.filter(v=>v!==null) as number[]).sort((a,b)=>a-b);
  const n = valid.length;
  const pct = (q:number) => valid[Math.floor(n*q)] ?? 0;
  const BINS=50, vMin=valid[0]??-600000, vMax=valid[n-1]??800000;
  const margin = (vMax-vMin)*0.05 || 100000;
  const CMIN=vMin-margin, CMAX=vMax+margin, bs=(CMAX-CMIN)/BINS;
  const hist = Array(BINS).fill(0);
  valid.forEach(v => { const b=Math.min(BINS-1, Math.max(0, Math.floor((v-CMIN)/bs))); hist[b]++; });
  const hist_data = hist.map((cnt,i) => ({ x:CMIN+i*bs+bs/2, cnt }));

  // Ertragsvorschau (jede 2. Woche)
  const trend = [];
  for (let w = 0; w < totalWeeks; w += 2) {
    const wv = (wochenCF[w].filter(v=>v!==null) as number[]).sort((a,b)=>a-b);
    const wn = wv.length;
    if (wn === 0) continue;
    const jahr = Math.floor(w / 52) + 1;
    trend.push({
      woche: `J${jahr} W${(w%52)+1}`,
      p5:wv[Math.floor(wn*.05)]??0, p25:wv[Math.floor(wn*.25)]??0,
      median:wv[Math.floor(wn*.5)]??0, p75:wv[Math.floor(wn*.75)]??0,
      p95:wv[Math.floor(wn*.95)]??0,
    });
  }

  // Reinvermögen §19 InsO (jede 2. Woche)
  const reinvermoegenTrend = [];
  for (let w = 0; w < totalWeeks; w += 2) {
    const rv = (wochenRV[w].filter(v=>v!==null) as number[]).sort((a,b)=>a-b);
    const rn = rv.length;
    if (rn === 0) continue;
    const jahr = Math.floor(w / 52) + 1;
    reinvermoegenTrend.push({
      woche: `J${jahr} W${(w%52)+1}`,
      p5:rv[Math.floor(rn*.05)]??0, p25:rv[Math.floor(rn*.25)]??0,
      median:rv[Math.floor(rn*.5)]??0, p75:rv[Math.floor(rn*.75)]??0,
      p95:rv[Math.floor(rn*.95)]??0,
    });
  }

  // Zahlungsmittelbestand §17 InsO (jede 2. Woche)
  const zahlungsmittelTrend = [];
  for (let w = 0; w < totalWeeks; w += 2) {
    const zm = (wochenZM[w].filter(v=>v!==null) as number[]).sort((a,b)=>a-b);
    const zn = zm.length;
    if (zn === 0) continue;
    const jahr = Math.floor(w / 52) + 1;
    zahlungsmittelTrend.push({
      woche: `J${jahr} W${(w%52)+1}`,
      p5:zm[Math.floor(zn*.05)]??0, p25:zm[Math.floor(zn*.25)]??0,
      median:zm[Math.floor(zn*.5)]??0, p75:zm[Math.floor(zn*.75)]??0,
      p95:zm[Math.floor(zn*.95)]??0,
    });
  }

  // Marker: Median-Woche des jeweiligen Eintritts
  const makeMarker = (wochen: number[]): string|null => {
    if (wochen.length === 0) return null;
    wochen.sort((a,b)=>a-b);
    const medianW = wochen[Math.floor(wochen.length * 0.5)];
    const rounded = Math.floor(medianW / 2) * 2;
    const jahr = Math.floor(rounded / 52) + 1;
    return `J${jahr} W${(rounded%52)+1}`;
  };

  self.postMessage({
    type: "result",
    data: {
      prob: gefaehrdet/p.n_sim,
      p5:pct(.05), p25:pct(.25), p50:pct(.5), p75:pct(.75), p95:pct(.95),
      hist_data, trend,
      reinvermoegenTrend,
      zahlungsmittelTrend,
      ueberschuldungMarker: makeMarker(ueberschuldungWoche),
      zahlungsunfaehigMarker: makeMarker(zahlungsunfaehigWoche),
      n_sim: p.n_sim, gefaehrdet,
      anzahlUeberschuldet: ueberschuldungWoche.length,
      anzahlZahlungsunfaehig: zahlungsunfaehigWoche.length,
    },
  });
};
