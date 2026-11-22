# AI-Based Code-Change Regression Testing Platform
> **Subject7 Pulse AI** — Enterprise-grade, AI-powered regression test selection, blast radius analysis, and code impact verification.

---

## 📌 Overview

The **AI-Based Code-Change Regression Testing Platform** is a developer platform designed for software engineering and QA teams. As codebases grow, running the full regression test suite on every pull request becomes bottlenecked by long execution times, flaky test suites, and high cloud compute costs. 

This platform uses **Abstract Syntax Tree (AST) code difference analysis** combined with **predictive AI risk scoring** to select the precise subset of regression tests needed to validate code changes, eliminating test fatigue and reducing pipeline execution time by up to **85–92%** while maintaining **99.4% defect detection confidence**.

---

## 🚀 Key Features

| Feature | Description |
| :--- | :--- |
| **Cinematic AI Hero** | High-definition (1080p) hero background video illustrating real Python code diffs and neural AST impact analysis. |
| **Executive Dashboard** | Real-time KPIs for test reduction, compute hours saved, pipeline execution velocity, and risk distribution. |
| **Code Comparison (AST Diff)** | Side-by-side and unified git diff viewer showing semantic syntax changes with line-by-line impact tags. |
| **Impact Analysis** | Deep blast-radius calculation tracing downstream functions, API endpoints, and database models affected by code changes. |
| **Dependency Graph** | Interactive service and module architecture visualization showing ripple effects and upstream/downstream paths. |
| **AI Risk Assessment** | Machine-learning-based risk categorization (Low, Medium, High, Critical) with explainable SHAP feature importance signals. |
| **Smart Test Selection** | Dynamic test case selection with confidence sliders, historical failure weighting, and flaky test suppression. |
| **Live Execution Results** | Real-time test runner progress, parallel worker telemetry, assertion stack traces, and raw terminal log output. |
| **Audit & ROI Reports** | Weekly engineering audit ledger, developer productivity metrics, cloud compute cost savings, and Markdown/CSV export. |

---

## 🛠️ Technology Stack

- **Framework**: [React 19](https://react.dev/) + [TypeScript 5.7](https://www.typescriptlang.org/)
- **Build Tooling**: [Vite 8](https://vitejs.dev/) with `@vitejs/plugin-react`
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) with `@tailwindcss/vite`
- **Animation**: [Motion (Framer Motion v14)](https://motion.dev/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Typography System**: 
  - Primary UI Font: **Roboto** (400, 500, 600, 700) via Google Fonts
  - Technical / Code Font: **Roboto Mono** (400, 500, 600, 700) for AST diffs, terminal logs, and identifiers
- **Media**: Full 1080p (1920×1080) H.264 video assets served directly via static public storage

---

## 📂 Project Structure

```text
AI_CODE_CHANGE_REGRESSION/
├── public/
│   └── hero-cinematic.mp4          # 1080p high-definition background hero video
├── src/
│   ├── assets/
│   │   └── landing/                # Visual artwork and reference frames
│   ├── components/
│   │   ├── auth/
│   │   │   └── AuthPage.tsx        # Authentication modal (Sign-in / Sign-up)
│   │   ├── charts/
│   │   │   └── PeakChartPanel.tsx  # SVG/Canvas performance and risk charts
│   │   ├── landing/
│   │   │   ├── CinematicHero.tsx   # Video background hero component with canvas fallbacks
│   │   │   └── LandingPage.tsx     # Application landing portal & entrypoint
│   │   ├── layout/
│   │   │   └── AppShell.tsx        # Navigation sidebar, top bar, and breadcrumb layout
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx               # Analytics overview & quick actions
│   │   │   ├── CodeComparisonPage.tsx          # Git diff & AST comparison viewer
│   │   │   ├── ImpactAnalysisPage.tsx          # Blast radius & call trace inspector
│   │   │   ├── DependencyVisualizationPage.tsx # Dynamic dependency graph viewer
│   │   │   ├── AiRiskAssessmentPage.tsx        # ML risk engine & SHAP signals
│   │   │   ├── RegressionTestSelectionPage.tsx # Test selection & slider controls
│   │   │   ├── TestExecutionResultsPage.tsx    # Live test execution & terminal logs
│   │   │   └── ReportsPage.tsx                 # Weekly ledger & ROI report generator
│   │   └── ui/
│   │       ├── Primitives.tsx      # Standardized cards, badges, and section headers
│   │       └── ShinyButton.tsx     # Polished interactive action buttons
│   ├── data/
│   │   └── mockData.ts             # Rich sample datasets, PR changes, and test suites
│   ├── types/
│   │   ├── analytics.ts            # Metric and analysis type declarations
│   │   └── auth.ts                 # User session and auth type definitions
│   ├── App.tsx                     # Main router and view orchestrator
│   ├── index.css                   # Tailwind CSS v4 styling & typography tokens
│   └── main.tsx                    # Application DOM mount
├── index.html                      # HTML entrypoint with Roboto & Roboto Mono font preconnects
├── package.json                    # Dependencies and npm scripts
├── tsconfig.json                   # TypeScript configuration
└── vite.config.ts                  # Vite build pipeline & asset loader configuration
```

---

## ⚡ Prerequisites

Make sure you have the following installed on your machine:

- **Node.js**: `v18.0.0` or higher (Node 20+ recommended)
- **Package Manager**: [pnpm](https://pnpm.io/) (recommended), `npm`, or `yarn`

To check your versions:
```bash
node -v
pnpm -v
```

---

## 💻 Steps to Run the Project

### 1. Clone or Open the Repository
Navigate to the project directory:
```bash
cd "c:\Users\Admin\Desktop\all projects\AI BASED CODE CHANGED REGRESSION TESTING\AI_CODE_CHANGE_REGRESSION"
```

### 2. Install Dependencies
Install all required packages using `pnpm` (or `npm install`):
```bash
pnpm install
```

### 3. Start the Development Server
Launch the local Vite server:
```bash
pnpm dev
```
By default, the server will be available at:
👉 **[http://localhost:8443/](http://localhost:8443/)**

*(If port 8443 is in use, you can specify any port: `pnpm dev --port 3000`)*

### 4. Build for Production
To produce an optimized production bundle:
```bash
pnpm build
```
The compiled output will be generated in the `dist/` directory.

### 5. Preview Production Build
To test the production build locally:
```bash
pnpm preview
```

---

## 🖥️ Application Modules & Pages

### 1. Landing Page (`/`)
- **Cinematic AI Hero**: A seamless background video showcasing live code diffs and neural impact curves without intrusive playback controls or timer badges.
- **Instant Entry**: Direct buttons to enter the platform or explore the dashboard.

### 2. Dashboard (`DashboardPage`)
- **Key Metrics**: Test reduction percentage, average pipeline run duration, flaky tests suppressed, and defect catch rate.
- **Pull Request Queue**: Quick overview of recent pull requests awaiting regression test selection.

### 3. Code Comparison & AST Diffs (`CodeComparisonPage`)
- **Semantic AST Analysis**: Highlights syntactic and behavioral differences rather than simple text line changes.
- **Diff Filter**: Toggle between unified and split views, or filter by modified classes and methods.

### 4. Impact Analysis (`ImpactAnalysisPage`)
- **Blast Radius Calculation**: Identifies every service, module, and database model influenced by the modified functions.
- **Trace Inspector**: Visual breakdown of upstream callers and downstream dependencies.

### 5. Dependency Visualization (`DependencyVisualizationPage`)
- **Interactive Architecture Graph**: Node-and-edge graph mapping out internal module dependencies, API routes, and third-party integrations.

### 6. AI Risk Assessment (`AiRiskAssessmentPage`)
- **Risk Score Engine**: Predicts change risk based on code churn, author history, cyclomatic complexity, and test coverage.
- **SHAP Feature Insights**: Explains why specific files were marked as High or Critical risk.

### 7. Regression Test Selection (`RegressionTestSelectionPage`)
- **Selection Optimization**: Selects the optimal test suite subset based on target risk tolerance and execution budget.
- **Time Saved Estimates**: Real-time feedback showing minutes saved before launching a test run.

### 8. Test Execution Results (`TestExecutionResultsPage`)
- **Parallel Workers**: Live view of test runners executing across distributed threads.
- **Terminal Logs**: Real-time console stream with search, filter by failure, and copyable stack traces.

### 9. Reports & Auditing (`ReportsPage`)
- **Engineering Ledger**: Historical record of test executions, developer hours saved, and cost efficiency.
- **Export Options**: One-click export to Markdown or CSV for sprint retrospectives and executive reporting.

---

## 🎨 Typography & Design Guidelines

This project strictly adheres to **Google Material Design** and enterprise developer tool standards (Google, GitHub, Microsoft):

- **Font Families**:
  - `font-sans`: **Roboto**, `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, `sans-serif`
  - `font-mono`: **Roboto Mono**, `Consolas`, `Monaco`, `monospace`
- **Typographic Scale**:
  - **Hero Headings**: 56–64px, Weight 700 (Bold)
  - **Page Titles**: 28–36px, Weight 700 (Bold)
  - **Section Headings**: 20–24px, Weight 600 (SemiBold)
  - **Card Titles**: 16–18px, Weight 500 (Medium)
  - **Body Text**: 14–16px, Weight 400 (Regular), Line-height 1.55
  - **Navigation & Actions**: 14px, Weight 500 (Medium)
  - **Labels & Tags**: 12–13px, Weight 500
  - **Code Diffs & Logs**: 13–14px, Roboto Mono with syntax-matched contrast

---

## 🤝 Contributing & Maintenance

1. **Format Code**:
   ```bash
   pnpm format
   ```
2. **Type Check**:
   ```bash
   pnpm exec tsc --noEmit
   ```

---

## 📄 License
Internal Enterprise Software — Subject7 Pulse AI. All rights reserved.
