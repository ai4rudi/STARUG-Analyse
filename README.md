# StaRUG-Analyse — Risikofrüherkennungssystem für Transportbetriebe

> **Stochastisches Insolvenz-Frühwarnsystem nach §1 StaRUG**  
> Monte Carlo · Gauß-Copula · Log-Normal · Compound-Poisson  
> React + Vite · Supabase · TypeScript

---

## Projektziel

Dieses System ermöglicht GmbH-Geschäftsführern in der Transportbranche die gesetzlich vorgeschriebene
Risikofrüherkennung nach **§1 StaRUG** (Unternehmensstabilisierungs- und -restrukturierungsgesetz)
eigenständig und dokumentiert durchzuführen.

**Kernphilosophie:**  
Das System schützt durch **Transparenz und Überprüfbarkeit**, nicht durch Blackbox-Ausgaben.
Jede Verteilungsannahme ist wissenschaftlich begründet, jede Deaktivierung eines Risikos wird
mit Zeitstempel protokolliert. Die Verantwortung für die Parameterkonfiguration und die
Auswahl der relevanten Risikokategorien liegt **ausschließlich beim Mandanten**.

FSA24 stellt ein technisches Werkzeug zur Verfügung — keine Beratungsleistung.

---

## Rechtlicher Rahmen

| Norm | Inhalt | Relevanz |
|------|--------|----------|
| **§1 StaRUG** | Pflicht zur Risikofrüherkennung bei haftungsbeschränkten Gesellschaften | Kernpflicht |
| **§43 GmbHG** | Persönliche Haftung der Geschäftsführung bei Pflichtverletzung | Haftungsrisiko GF |
| **§15a InsO** | Insolvenzantragspflicht bei Zahlungsunfähigkeit / Überschuldung | Handlungsschwelle |
| **HGB §§407–450** | Frachtführerhaftung, Haftungsdurchbrechung | Branchenspezifisch |
| **CMR** | Internationale Güterbeförderung, Haftungsgrenzen | Branchenspezifisch |
| **Art. 83 DSGVO** | Bußgelder bei Datenschutzverstößen | Compliance-Risiko |

---

## Mathematische Grundlagen

### Eingesetzte Verteilungsfunktionen

#### 1. Umsatz — Log-Normal mit Sprungdiffusion
```
X_Umsatz ~ LogNormal(μ_ln, σ_ln)
μ_ln = ln(μ) − σ²/2
σ_ln = √ln(1 + CV²)

Zusatz-Sprung: P(Schock) · (1 − LogNormal(|jump_mean|, 0.4))
```
**Begründung:** Umsatzprozesse sind multiplikativ — prozentuale Schwankungen dominieren.
Log-Normal ist das Standardmodell für solche Prozesse (Aitchison & Brown 1957, Black & Scholes 1973).
Diskrete Schocks (Konjunktureinbruch, Großkundenverlust) werden durch Bernoulli-Sprungprozess modelliert.

#### 2. Dieselkosten — Log-Normal via Gauß-Copula
```
X_Diesel ~ LogNormal, Quantil aus Gauß-Copula
Abhängigkeit: ρ(Umsatz, Diesel) ≈ +0.55
```
**Begründung:** Energiepreise sind empirisch log-normal verteilt und rechtsschieft (Pindyck 2004).
Normalverteilung würde negative Preise zulassen und Extrempreise unterschätzen.

#### 3. Forderungsausfälle — Compound-Poisson-Prozess
```
S = Σᵢ₌₁ᴺ Xᵢ
N ~ Poisson(λ · Konjunkturfaktor)   [Anzahl Ausfälle]
Xᵢ ~ LogNormal(μ_X, CV_X)          [Einzelschadenhöhe]

E[S] = λ · μ_X
Var[S] = λ · (σ²_X + μ²_X)
```
**Begründung:** Aktuarieller Standard für Kreditrisikomodellierung (Klugman et al. 2012).
Normalverteilung unterschätzt systematisch seltene Großausfälle (Kundeninsolvenzen),
die eine GmbH direkt in die Insolvenz treiben können.

#### 4. Gauß-Copula — Korrelationsstruktur
```
U = Φ(L · Z),    Z ~ N(0,1)³
L = Cholesky(Σ),  Σ = Korrelationsmatrix

Σ = | 1        ρ_ud    ρ_ua |
    | ρ_ud     1       ρ_da |
    | ρ_ua     ρ_da    1    |
```
**Begründung:** In Rezessionen fallen Umsatz und Forderungsausfälle gleichzeitig (Tail-Dependence).
Unabhängigkeitsannahme würde Extremszenarien systematisch unterschätzen.
(Embrechts, McNeil & Straumann 2002)

#### 5. Compliance-Risiken — Bernoulli-Ereignisse
```
Schaden_DSGVO = Bernoulli(p) · min(LogNormal(μ, CV), 0.04 · Umsatz)
Schaden_HGB   = Compound-Poisson (analog Forderungsausfälle)
Schaden_AGG   = Bernoulli(p) · LogNormal(μ, CV)
```

### Monte Carlo Simulation
```python
# Pseudocode
for s in range(N_SIM):
    [U_umsatz, U_diesel, U_ausfall] = gauss_copula(L)
    
    umsatz  = lognormal_inv(U_umsatz, μ, CV)
    if random() < p_sprung:
        umsatz *= (1 - sprunggroesse)
    
    diesel  = lognormal_inv(U_diesel, umsatz * anteil, CV)
    ausfall = compound_poisson(λ * konjunktur(U_ausfall), μ_x, CV_x)
    
    cashflow = umsatz - diesel - personal - maut - fix - ausfall - zinsen - tilgung
    eigenkapital += ebit
    
    if eigenkapital < 0 or cashflow << eigenkapital:
        insolvent += 1

P(Insolvenz) = insolvent / N_SIM
```

---

## Risikokategorien

| ID | Kategorie | Modell | Pflichtfeld |
|----|-----------|--------|-------------|
| `umsatz` | Umsatzrisiken | Log-Normal + Sprung | ✅ |
| `diesel` | Energiekosten | Log-Normal (Copula) | — |
| `personal` | Personalrisiken | Normal | — |
| `forderung` | Forderungsausfälle | Compound-Poisson | — |
| `hgb` | HGB §407–450 / CMR | Compound-Poisson | — |
| `dsgvo` | DSGVO-Bußgelder | Bernoulli × Log-Normal | — |
| `iso` | ISO-Compliance | Bernoulli × Pauschale | — |
| `versicherung` | Obliegenheitsverletzungen | Bernoulli × Log-Normal | — |
| `diskriminierung` | AGG-Verstöße | Bernoulli × Pauschale | — |

Jede **Deaktivierung** wird mit Zeitstempel protokolliert und erscheint im Gutachten.

---

## StaRUG-Ampelsystem

| Klasse | Wahrscheinlichkeit | Maßnahme |
|--------|--------------------|----------|
| **I — Grün** | < 5 % | Kein akuter Handlungsbedarf |
| **II — Gelbgrün** | 5–10 % | Liquiditätspuffer aufbauen, halbjährliche Neuberechnung |
| **III — Gelb** | 10–20 % | Maßnahmenplan einleiten (§2 StaRUG) |
| **IV — Orange** | 20–35 % | Restrukturierungsberater hinzuziehen |
| **V — Rot** | > 35 % | Insolvenzantragspflicht §15a InsO prüfen |

---

## Technischer Stack

```
Frontend
├── React 18 + TypeScript
├── Vite (Build)
├── Recharts (Visualisierungen)
└── Tailwind CSS

Backend / Datenbank
├── Supabase
│   ├── Auth (Login, Rollen: Mandant / Steuerberater)
│   ├── PostgreSQL
│   │   ├── profiles
│   │   ├── simulationen (Parameter + Ergebnisse, versioniert)
│   │   ├── fragenkataloge (konfigurierbar pro Mandant)
│   │   └── gutachten (PDF-Referenzen)
│   └── Storage (Excel-Uploads, PDF-Gutachten)

Deployment
└── VPS / fsa24.de  (alternativ Vercel)
```

---

## Projektstruktur

```
starug/
├── README.md                    ← Diese Datei
├── IMPRESSUM.md
├── .env.example
│
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   │
│   ├── math/                    ← Verteilungsfunktionen (rein mathematisch)
│   │   ├── distributions.ts     ← LogNormal, Poisson, Normal
│   │   ├── copula.ts            ← Gauß-Copula, Cholesky
│   │   ├── montecarlo.ts        ← Simulations-Engine
│   │   └── statistics.ts        ← Perzentile, Konvergenz
│   │
│   ├── components/
│   │   ├── RisikoKonfigurator/  ← Risikokategorien aktivieren/deaktivieren
│   │   ├── Methodik/            ← Wissenschaftliche Dokumentation
│   │   ├── ParameterEditor/     ← Eingabefelder je Kategorie
│   │   ├── Simulation/          ← Ausführung + Fortschritt
│   │   ├── Ergebnis/            ← Ampel, Charts, Perzentile
│   │   └── Gutachten/           ← PDF-Export
│   │
│   ├── supabase/
│   │   ├── client.ts
│   │   ├── auth.ts
│   │   └── queries.ts
│   │
│   └── types/
│       └── simulation.ts
│
├── supabase/
│   └── migrations/
│       ├── 001_profiles.sql
│       ├── 002_simulationen.sql
│       ├── 003_fragenkataloge.sql
│       └── 004_gutachten.sql
│
└── public/
```

---

## Datenbank-Schema (Supabase / PostgreSQL)

```sql
-- Mandanten-Profile
CREATE TABLE profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users,
  firma       TEXT,
  rechtsform  TEXT,           -- GmbH, GmbH & Co. KG, etc.
  branche     TEXT DEFAULT 'transport',
  steuerberater_id UUID REFERENCES profiles(id),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Simulationen (versioniert)
CREATE TABLE simulationen (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profil_id   UUID REFERENCES profiles(id),
  params      JSONB NOT NULL,           -- Alle Eingabeparameter
  aktive_risiken TEXT[],               -- Aktivierte Kategorien
  deaktiviert JSONB[],                 -- Protokoll Deaktivierungen
  ergebnis    JSONB,                   -- Wahrscheinlichkeit, Perzentile
  risikoklasse INT,                    -- I–V
  n_sim       INT DEFAULT 8000,
  n_jahre     INT DEFAULT 3,
  ts          TIMESTAMPTZ DEFAULT NOW()
);

-- Fragenkataloge (konfigurierbar)
CREATE TABLE fragenkataloge (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profil_id   UUID REFERENCES profiles(id),
  kategorie   TEXT,                    -- hgb, dsgvo, iso, etc.
  fragen      JSONB,                   -- Fragenliste mit Gewichtung
  konfiguriert_von UUID,               -- Mandant oder Steuerberater
  ts          TIMESTAMPTZ DEFAULT NOW()
);
```

---

## Geplante Features

### Phase 1 — Öffentliche Demo (aktuell)
- [x] Monte Carlo Simulation (8.000 Läufe)
- [x] Gauß-Copula Korrelationsstruktur
- [x] Log-Normal, Compound-Poisson, Sprungdiffusion
- [x] Risiko-Konfigurator mit Deaktivierungs-Protokoll
- [x] Wissenschaftliche Methodik-Dokumentation
- [x] StaRUG-Ampelsystem (5 Stufen)
- [x] Cashflow-Histogramm + Perzentil-Band

### Phase 2 — Login & Datenpersistenz
- [ ] Supabase Auth (Mandant / Steuerberater-Rollen)
- [ ] Gespeicherte Simulationsprofile
- [ ] Verlaufsvergleich (Simulation Jan vs. Jul)
- [ ] Steuerberater kann Fragenkatalog für Mandant konfigurieren

### Phase 3 — Erweiterte Datenquellen
- [ ] Excel-Import (Ertragsprognose mit variablem Dieselpreis)
- [ ] Kalibrierung auf historische Unternehmensdaten
- [ ] Sensitivitätsanalyse (Tornado-Chart)

### Phase 4 — Gutachten
- [ ] PDF-Export mit Datum, Parametern, Methodik-Nachweis
- [ ] Deaktivierte Risiken als dokumentierter Haftungshinweis
- [ ] Konvergenznachweis (Standardfehler der Schätzung)
- [ ] Signaturfeld für Mandant

---

## Excel-Integration (geplant)

Die verknüpften Excel-Tabellen mit variabler Ertragsprognose (Diesel-Szenariorechnung)
sollen als **Kalibrierungsgrundlage** für die Simulation dienen:

- Historische Ist-Werte → Maximum-Likelihood-Schätzung der Verteilungsparameter
- Diesel-Szenarien → Kalibrierung des Log-Normal CV
- Umsatz-Szenarien → Kalibrierung Sprungwahrscheinlichkeit

**Upload-Format:** `.xlsx` via Supabase Storage  
**Verarbeitung:** SheetJS im Browser → Parameter-Extraktion → Simulation

---

## Entwicklung lokal starten

```bash
# Voraussetzungen: Node.js ≥ 18, npm

git clone [repo-url]
cd starug

npm install

# Supabase-Zugangsdaten in .env eintragen:
cp .env.example .env
# VITE_SUPABASE_URL=...
# VITE_SUPABASE_ANON_KEY=...

npm run dev
# → http://localhost:5173
```

---

## Literatur

- Aitchison, J. & Brown, J.A.C. (1957). *The Lognormal Distribution*. Cambridge University Press.
- Black, F. & Scholes, M. (1973). The Pricing of Options and Corporate Liabilities. *Journal of Political Economy*, 81(3).
- Embrechts, P., McNeil, A. & Straumann, D. (2002). Correlation and Dependence in Risk Management. *Risk Management: Value at Risk and Beyond*.
- Grandell, J. (1991). *Aspects of Risk Theory*. Springer.
- Klugman, S.A., Panjer, H.H. & Willmot, G.E. (2012). *Loss Models: From Data to Decisions*. Wiley.
- Pindyck, R.S. (2004). Volatility and Commodity Price Dynamics. *Journal of Futures Markets*, 24(11).

---

## Impressum

**FSA24 — Versicherungsmakler**  
Klaus Arnold (Dipl.-Phys.)  
[Straße und Hausnummer]  
01[PLZ] Dresden  

Telefon: [Telefonnummer]  
E-Mail: [E-Mail-Adresse]  
Web: [https://www.fsa24.de](https://www.fsa24.de)

**Aufsichtsbehörde:**  
Industrie- und Handelskammer Dresden  
Registrierung: §34d GewO, Erlaubnisregister DIHK  
IHK-Registernummer: [Nummer]

**Datenschutzbeauftragter:** Klaus Arnold  
**USt-IdNr.:** [Nummer]

---

**Haftungsausschluss:**  
Dieses System stellt kein Beratungsprodukt dar und ersetzt keine rechtliche oder steuerliche Beratung.
Es ist ein technisches Werkzeug zur Unterstützung der gesetzlichen Dokumentationspflicht nach §1 StaRUG.
Die Einspeisung, Validierung und Verantwortung für die Risikoparameter liegt ausschließlich beim Nutzer.
FSA24 übernimmt keine Haftung für Entscheidungen, die auf Basis dieser Simulationsergebnisse getroffen werden.

---

*Letzte Aktualisierung: März 2026*
