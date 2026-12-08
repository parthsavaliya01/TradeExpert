// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * Questions to start from, grouped as the built-in skills are. Each fills the input instead of sending,
 * so a person can change the ticker or the period first; `{ticker}` marks what to replace.
 */
export type Example = { title: string; prompt: string; skill?: string };
export type ExampleGroup = { group: string; blurb: string; examples: Example[] };

export const EXAMPLES: ExampleGroup[] = [
  {
    group: "India",
    blurb: "NSE and BSE stocks, priced in rupees (write RELIANCE.NS, NSE:RELIANCE or XNSE:RELIANCE)",
    examples: [
      {
        title: "How a stock traded",
        prompt: "How has RELIANCE.NS traded over the past year: return, volatility and worst drawdown?",
        skill: "performance-comparison",
      },
      {
        title: "Compare IT majors",
        prompt:
          "Compare TCS.NS, INFY.NS and WIPRO.NS over the last two years: returns, volatility and correlation.",
        skill: "performance-comparison",
      },
      {
        title: "Technicals",
        prompt: "Technical analysis of HDFCBANK.NS: trend, momentum and key levels.",
        skill: "technical-analysis",
      },
      {
        title: "Portfolio review",
        prompt:
          "Review a portfolio of 40% RELIANCE.NS, 30% TCS.NS and 30% HDFCBANK.NS: risk, correlation and better weights.",
        skill: "portfolio-review",
      },
      {
        title: "Price risk",
        prompt: "What are the price risks of holding ITC.NS: volatility, drawdowns and value at risk?",
        skill: "risk-assessment",
      },
    ],
  },
  {
    group: "Companies",
    blurb: "One company, from a quick look to a full report",
    examples: [
      { title: "Company snapshot", prompt: "Give me a quick snapshot of AAPL.", skill: "company-snapshot" },
      {
        title: "Full analysis",
        prompt: "Full analysis of NVDA: business, results, valuation and risks.",
        skill: "full-analysis",
      },
      {
        title: "Earnings preview",
        prompt: "What should I expect from MSFT's next earnings report?",
        skill: "earnings-preview",
      },
      { title: "Earnings review", prompt: "What did AMZN's latest quarter show?", skill: "earnings-review" },
      {
        title: "Filing review",
        prompt: "What changed in TSLA's latest 10-K or 10-Q?",
        skill: "filing-review",
      },
    ],
  },
  {
    group: "Valuation",
    blurb: "What a company is worth, and under which assumptions",
    examples: [
      {
        title: "DCF valuation",
        prompt: "Run a DCF valuation of GOOGL with a sensitivity grid.",
        skill: "dcf-valuation",
      },
      {
        title: "Relative valuation",
        prompt: "How is META valued against its peers on multiples?",
        skill: "relative-valuation",
      },
      {
        title: "Scenarios",
        prompt: "Bull, base and bear cases for AMD over the next year.",
        skill: "scenario-analysis",
      },
    ],
  },
  {
    group: "Markets",
    blurb: "The economy, sectors and how instruments have traded",
    examples: [
      { title: "Market brief", prompt: "What moved markets in the latest session?", skill: "market-brief" },
      {
        title: "Macro outlook",
        prompt: "What is the state of the US economy right now?",
        skill: "macro-outlook",
      },
      {
        title: "Sector review",
        prompt: "Review the semiconductor sector: leaders, laggards and valuations.",
        skill: "sector-review",
      },
      {
        title: "Compare",
        prompt: "Compare AAPL, MSFT and GOOGL over the last year.",
        skill: "performance-comparison",
      },
      {
        title: "Technicals",
        prompt: "Technical analysis of SPY: trend, momentum and key levels.",
        skill: "technical-analysis",
      },
    ],
  },
  {
    group: "Risk",
    blurb: "What could go wrong, and how holdings behave together",
    examples: [
      {
        title: "Risk assessment",
        prompt: "What are the main risks of holding TSLA?",
        skill: "risk-assessment",
      },
      {
        title: "Portfolio review",
        prompt:
          "Review a portfolio of 40% AAPL, 30% MSFT, 20% JNJ and 10% XOM: risk, correlation and better weights.",
        skill: "portfolio-review",
      },
      {
        title: "Challenge a view",
        prompt: "I think NVDA will keep outperforming. Make the case against it.",
        skill: "thesis-review",
      },
    ],
  },
];

/** The first few, for the welcome screen's top row. */
const pick = (group: string, index: number) => EXAMPLES.find((each) => each.group === group)?.examples[index];
export const FEATURED: Example[] = [
  pick("Markets", 0),
  pick("Companies", 0),
  pick("Valuation", 0),
  pick("Markets", 3),
].filter((example): example is Example => example !== undefined);
