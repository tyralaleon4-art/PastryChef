/**
 * Styles shared by every printed document (recipe card, production plan).
 * Everything is scoped to `.pp-print`: the recipe card's <style> also lives in
 * the app document while its dialog is open, so unscoped rules would leak.
 */
export const PRINT_CSS = `
  .pp-print, .pp-print * { box-sizing: border-box; }
  .pp-print {
    background: #FFFFFF !important;
    color: #2B1B17;
    font-family: 'Inter', system-ui, sans-serif;
    font-size: 11px;
    line-height: 1.5;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .pp-print p, .pp-print ol, .pp-print h1, .pp-print h2, .pp-print h3 { margin: 0; padding: 0; }
  .pp-print .pp-num {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }

  .pp-print .pp-brand > div {min-width:0;overflow-wrap:anywhere}
  .pp-print .pp-studio {font-size:13px;font-weight:600;margin-bottom:5px;overflow-wrap:anywhere;}
  .pp-print .pp-header {
    break-inside: avoid;page-break-inside: avoid;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 24px;
    padding-bottom: 14px;
    border-bottom: 1.5px solid #2B1B17;
  }
  .pp-print .pp-brand { display: flex; align-items: center; gap: 16px; min-width: 0; }
  .pp-print .pp-logo { display: block; max-height: 54px; max-width: 108px; height:auto; width:auto; flex-shrink:0; }
  .pp-print .pp-title {
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    font-size: 23px;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: 0;
    color: #2B1B17;
    overflow-wrap: anywhere;
  }
  .pp-print .pp-subtitle { margin-top: 4px; font-size: 11px; color: #6F5E56; }
  .pp-print .pp-doc { text-align: right; flex-shrink: 0; }
  .pp-print .pp-doc-type {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 1.4px;
    text-transform: uppercase;
    color: #A47551;
  }
  .pp-print .pp-doc-date { margin-top: 4px; font-size: 10px; color: #6F5E56; }

  .pp-print .pp-kpis { display: flex; gap: 10px; margin-top: 18px; }
  .pp-print .pp-kpi {
    flex: 1 1 0;
    min-width: 0;
    padding: 10px 12px;
    background: #FAF8F5;
    border: 1px solid #E6DDD2;
    border-radius: 8px;
  }
  .pp-print .pp-kpi-label { font-size: 9.5px; color: #6F5E56; }
  .pp-print .pp-kpi-value {
    margin-top: 3px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.35;
    color: #2B1B17;
  }
  .pp-print .pp-kpi-note { font-size: 9.5px; color: #6F5E56; }

  .pp-print .pp-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
  .pp-print .pp-pill {
    display: inline-block;
    padding: 3px 10px;
    border: 1px solid #E6DDD2;
    border-radius: 999px;
    background: #FFFFFF;
    font-size: 10px;
    font-weight: 500;
    line-height: 1.4;
    color: #6F4E37;
  }

  .pp-print .pp-section { margin-top: 24px; }
  .pp-print .pp-section-title {
    padding-left: 10px;
    border-left: 3px solid #A47551;
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: 0;
    color: #2B1B17;
    break-after: avoid;
  }

  .pp-print .pp-table { width: 100%; margin-top: 12px; border-collapse: collapse; font-size: 11px; }
  .pp-print .pp-table thead tr { background: #2B1B17; }
  .pp-print .pp-table .pp-total { background: #F7F3EE; }
  .pp-print .pp-table th {
    padding: 8px 10px;
    background: #2B1B17;
    color: #FFFFFF;
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 0.5px;
    text-align: left;
    text-transform: uppercase;
  }
  .pp-print .pp-table th.pp-right { text-align: right; }
  .pp-print .pp-table td { padding: 7px 10px; border: 0; border-bottom: 1px solid #E6DDD2; vertical-align: top; }
  .pp-print .pp-table tbody tr:nth-child(even) td { background: #FCFBF9; }
  .pp-print .pp-table tbody tr.pp-total td {
    padding: 9px 10px;
    background: #F7F3EE;
    border-top: 1.5px solid #2B1B17;
    border-bottom: 0;
    font-weight: 700;
  }
  .pp-print .pp-table tr { break-inside: avoid; page-break-inside: avoid; }
  .pp-print .pp-muted { color: #6F5E56; font-size: 10px; }

  .pp-print .pp-steps { margin-top: 10px; list-style: none; }
  .pp-print .pp-step { display: flex; gap: 12px; padding: 4px 0; line-height: 1.6; break-inside: avoid; }
  .pp-print .pp-step-num {
    flex: 0 0 18px;
    font-family: 'JetBrains Mono', monospace;
    font-weight: 700;
    text-align: right;
    color: #A47551;
  }

  .pp-print .pp-allergens {
    margin-top: 24px;
    padding: 12px 14px;
    background: #FAF8F5;
    border: 1px solid #A47551;
    border-radius: 8px;
    break-inside: avoid;
  }
  .pp-print .pp-allergens-title { font-size: 11px; font-weight: 600; }
  .pp-print .pp-allergens .pp-tags { margin-top: 8px; }
  .pp-print .pp-allergens .pp-pill { border-color: #A47551; color: #2B1B17; }

  .pp-print .pp-recipe { margin-top: 20px; break-inside: avoid; page-break-inside: avoid; }
  .pp-print .pp-recipe-head { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; }
  .pp-print .pp-recipe-name {
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0;
  }
  .pp-print .pp-recipe .pp-table { margin-top: 8px; }

  .pp-print .pp-footer {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    margin-top: 28px;
    padding-top: 12px;
    border-top: 1px solid #E6DDD2;
    font-size: 9px;
    color: #6F5E56;
  }
`;
