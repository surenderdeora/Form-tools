import type { ToolContent } from '../types';

export const ageCalculator: ToolContent = ({ calculator }) => ({
  h1: 'Age calculator',
  title: 'Age Calculator: Exact Age in Years, Months and Days',
  description:
    'Find your exact age in years, months and days on any date, such as the “age as on” date of an exam notification. Free, and nothing leaves your device.',
  answer:
    'Enter your date of birth and the date on which a notification counts age to see your exact age in years, months and days, with leap years and short months counted by the calendar.',
  howTo: [
    `Enter your date of birth in “${calculator.age.birth}”. Picking it from the calendar keeps the day and the month from being swapped.`,
    `In “${calculator.age.asOn}”, enter the date on which the notification counts age. Leave it empty to see your age today.`,
    'Read your age in years, months and days. Under it are the same age in months, in weeks and in days, and the date of your next birthday.',
    'Compare your age with the age limits in the notification. Relaxations for categories are not added here: the notification gives them.',
  ],
  whyFail: [
    {
      problem: 'Checking your age today instead of on the date in the notification.',
      fix: `A notification with an age limit names the date on which age is counted, and your age on that day can differ from your age today. Enter that date in “${calculator.age.asOn}”.`,
    },
    {
      problem: 'Swapping the day and the month of the date of birth.',
      fix: 'A typed date follows the date format of your phone or computer, so 05/04/2000 can mean 5 April or 4 May. Pick the date from the calendar, which names the month.',
    },
    {
      problem: 'Working out the age by subtracting the year of birth.',
      fix: 'Subtracting years leaves out the months and days, so the result can be a year more than your real age on that date. Use the years, months and days shown here.',
    },
    {
      problem: 'Adding a category relaxation to your age.',
      fix: 'A relaxation changes the age limit, not your age. Compare the age shown here with the limit the notification gives for your category.',
    },
    {
      problem: 'The notification gives a range of birth dates instead of an age.',
      fix: 'If it says you must be born not earlier than one date and not later than another, compare your date of birth with those two dates. No age needs to be worked out.',
    },
  ],
  faqs: [
    {
      question: 'How is the age counted?',
      answer:
        'Whole years first, then whole months, then the days left over, the way birthdays are counted. Someone born on 15 March 2000 is 26 years, 4 months and 17 days old on 1 August 2026.',
    },
    {
      question: 'What if I was born on 29 February or on the 31st?',
      answer:
        'When a month has no such day, its last day counts instead. Someone born on 29 February is a year older on 28 February in years without a 29 February, and someone born on 31 January completes a month on the last day of February.',
    },
    {
      question: 'Is the last day counted too?',
      answer:
        'No. The age counts the days from your date of birth to the other date, as a calendar does: from 1 August to 2 August is 1 day. On your birthday you are a whole number of years old, with 0 months and 0 days.',
    },
    {
      question: 'Does the calculator tell me whether I can apply?',
      answer:
        'No. It gives your exact age on a date. Whether you can apply also depends on the lowest and highest ages allowed, the relaxations for your category and the other rules of the notification, so check them there.',
    },
    {
      question: 'Is my date of birth saved or sent anywhere?',
      answer:
        'No. The age is worked out in your browser, and your date of birth is not sent anywhere. It is not put in the page address either, so a link you share does not carry it.',
    },
    {
      question: 'Can I send the “age as on” date to friends?',
      answer: `Yes. Enter it in “${calculator.age.asOn}” and copy the settings link under the result. The link opens with that date filled in, and each person enters only their own date of birth.`,
    },
  ],
  sources: [],
});
