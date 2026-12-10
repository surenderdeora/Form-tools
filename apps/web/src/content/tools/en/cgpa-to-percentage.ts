import type { ToolContent } from '../types';

export const cgpaToPercentage: ToolContent = ({ calculator }) => ({
  h1: 'CGPA to percentage calculator',
  title: 'CGPA to Percentage: Convert with Your University’s Formula',
  description:
    'Convert CGPA to a percentage with the formula your university or board uses: × 9.5, × 10, (CGPA − 0.75) × 10 or your own. Free, with the working shown.',
  answer:
    'Enter your CGPA and choose the formula your university or board gives to see the percentage with its working, so you can check it before you fill in a form.',
  howTo: [
    `Type your CGPA in “${calculator.cgpa.cgpa}” as printed on your marksheet, such as 7.85.`,
    `Under “${calculator.cgpa.formula}”, choose the formula your university or board gives. It is often printed on the marksheet or published on the university’s website.`,
    `If your formula is not in the list, choose “${calculator.cgpa.formulas.custom}” and type its two numbers: what the CGPA is multiplied by, and what is added after that. A minus sign subtracts.`,
    'Read the percentage and the working under it, then fill it in the way the form asks, such as with two decimals or as a whole number.',
  ],
  whyFail: [
    {
      problem: 'Using × 9.5 or × 10 because someone else did.',
      fix: 'Universities and boards convert CGPA in different ways, so a formula that is right for one can be wrong for another. Use the one your own university or board gives.',
    },
    {
      problem: 'Converting a CGPA that is not out of 10.',
      fix: 'This calculator takes a CGPA from 0 to 10. If your marksheet uses a 4-point or another scale, use the conversion your university gives for that scale.',
    },
    {
      problem: 'Mixing up SGPA and CGPA.',
      fix: 'SGPA is the average of one semester, and CGPA the average of all the semesters so far. Convert the one the form asks for.',
    },
    {
      problem: 'Rounding the percentage up to reach a cut-off.',
      fix: 'Fill in the percentage the way the form says, and follow its rule if it asks for a whole number. A percentage rounded up may not match your marksheet when your documents are checked.',
    },
    {
      problem: 'Converting when the form asks for the CGPA itself.',
      fix: 'If the form has a field for the CGPA or grade points, type them exactly as printed on the marksheet. Convert only when it asks for a percentage.',
    },
  ],
  faqs: [
    {
      question: 'Which formula should I choose?',
      answer:
        'The one your university or board gives. It is often printed on the marksheet, written in the university’s rules for examinations, or published on its website. If you cannot find it, ask your college or the university’s examination section.',
    },
    {
      question: 'Why does this page not choose a formula for me?',
      answer:
        'Because there is no single rule. Each university or board sets its own, and the wrong formula gives the wrong percentage, so the page converts only with the formula you choose.',
    },
    {
      question: 'What does (CGPA − 0.75) × 10 mean?',
      answer:
        'Take 0.75 away from the CGPA, then multiply by 10. A CGPA of 8 becomes (8 − 0.75) × 10 = 72.5 %.',
    },
    {
      question: 'How do I use a formula that is not in the list?',
      answer: `Choose “${calculator.cgpa.formulas.custom}”, then type the number the CGPA is multiplied by and the number added after that. For example, (CGPA − 0.5) × 10 is the CGPA multiplied by 10, with −5 added.`,
    },
    {
      question: 'Is the percentage rounded?',
      answer:
        'Only when it has more than two decimal places. 7.05 × 9.5 is 66.975, which is shown as 66.98 %, and a line under the result says it was rounded.',
    },
    {
      question: 'Can I convert an SGPA too?',
      answer: `Yes, if your university converts SGPA with the same formula. Type the SGPA in “${calculator.cgpa.cgpa}”.`,
    },
    {
      question: 'Is anything I type sent anywhere?',
      answer:
        'No. The percentage is worked out in your browser. Your CGPA is not put in the page address, so a link you copy carries only the formula.',
    },
  ],
  sources: [],
});
