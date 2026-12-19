// Hand-labelled synthetic clinical notes for the PHI Scrubber harness.
// - PHI is marked inline as {{TYPE:text}}; parse() strips the marks and returns gold spans.
// - All people, numbers and places here are invented. Eponyms and look-alikes (Parkinson,
//   Down syndrome, "may", P.O.) are deliberately unmarked: the scrubber must leave them.

export const NOTES = [
  `Patient: {{NAME:Maria Gonzalez}}  DOB: {{DATE:03/14/1956}}  {{MRN:MRN: 48213907}}
CC: tremor. {{NAME:Mrs. Gonzalez}} reports worsening rest tremor since {{DATE:January 2023}}. History of Parkinson disease.
Plan: carbidopa-levodopa 25/100 mg P.O. TID. Follow up {{DATE:Feb 3, 2024}}. Call {{PHONE:(416) 555-2391}} with concerns.`,

  `Seen by {{NAME:Dr. Okafor}} on {{DATE:2024-05-02}}. {{NAME:James Whitfield}} is a {{AGE:92}}-year-old man with Down syndrome and early-onset Alzheimer disease.
Daughter {{NAME:Helen Whitfield}} (email {{EMAIL:helen.whitfield@mailbox.net}}) is power of attorney. Lives at {{ADDRESS:221 Maple Grove Avenue}}, Toronto {{ZIP:M4C 1B5}}.`,

  `ED note. Pt name: {{NAME:Chen, Wei}}. {{SSN:123-45-6789}} on file. Insurance {{ID:Member ID: QX7731902}}.
Presented with Bell palsy, right side. May improve with prednisone. Discharged {{DATE:6/7/24}}. Portal: {{URL:https://portal.example-hospital.org/chart/77}}`,

  `Follow-up for {{NAME:Fatima Ahmed}}, {{DATE:12 March 2024}}. Hashimoto thyroiditis, stable. TSH 2.1. Spouse {{NAME:Ali Ahmed}} present.
{{NAME:Ahmed}} asks about Graves disease risk for children. Next visit {{DATE:Sept 2024}}. Phone {{PHONE:647.555.0198}}.`,

  `Operative note — surgeon {{NAME:Prof. Lindqvist}}. Patient {{NAME:Robert Kane}}, {{MRN:Medical Record Number 0092231}}.
Procedure: laparoscopic cholecystectomy. Murphy sign positive pre-op. Device serial noted in chart. Logged from {{IP:10.24.8.199}}.`,

  `Telephone call with {{NAME:Mr. Haddad}} re: Crohn disease flare. Mother {{NAME:Leila Haddad}} also on line. Advised budesonide 9 mg daily.
Callback {{PHONE:+1 905-555-7723}}. Fax not used. Patient is {{AGE:101}} years old? No — chart says 61; corrected.`,

  `Admission {{DATE:Apr 9, 2025}}. {{NAME:Sarah Collins}} ({{MRN:MRN 7781234}}) with diabetic ketoacidosis. Kussmaul breathing noted.
Emergency contact: {{NAME:Daniel Collins}}, {{PHONE:416-555-0144}}. Address {{ADDRESS:58 Elm Street, Apt 4}}, {{ZIP:90210}}.`,

  `Clinic letter. Dear {{NAME:Dr. Novak}}, thank you for referring {{NAME:Priya Raman}} (DOB {{DATE:22/11/1988}}). Asperger syndrome previously diagnosed; Tourette features not seen.
Her {{ID:Health Card 5584-221-907}} was verified. Review in {{DATE:August 2025}}.`,

  `Progress: {{NAME:Kevin O'Neill}}, aged {{AGE:94}}, Cushing syndrome workup. Overnight dexamethasone test ordered.
Wife {{NAME:Mary O'Neill}} worried about falls. Home: {{ADDRESS:7 Harbour View Road}}. Email {{EMAIL:k.oneill@post.example.com}}.`,

  `Psych note. {{NAME:Mr. Tanaka}} (first name {{NAME:Hiroshi}}) attended alone. Mood low since {{DATE:Dec 2024}}. No SI. Continue sertraline 50 mg.
{{NAME:Tanaka}} prefers calls to {{PHONE:(604) 555-0110}} after 5 pm.`,
];

export function parse(marked) {
  const gold = [];
  let text = '';
  const re = /\{\{([A-Z]+):([^}]+)\}\}/g;
  let last = 0, m;
  while ((m = re.exec(marked))) {
    text += marked.slice(last, m.index);
    gold.push({ type: m[1], start: text.length, end: text.length + m[2].length, text: m[2] });
    text += m[2];
    last = m.index + m[0].length;
  }
  text += marked.slice(last);
  return { text, gold };
}

/** Clinical words that must survive scrubbing untouched. */
export const KEEP = ['Parkinson', 'Down syndrome', 'Alzheimer', 'Bell palsy', 'May improve', 'P.O.', 'Hashimoto', 'Graves', 'Murphy sign', 'Crohn', 'Kussmaul', 'Asperger', 'Tourette', 'Cushing', 'dexamethasone'];
