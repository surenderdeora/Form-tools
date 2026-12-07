import {
  ArrowUpWideNarrow,
  Cake,
  Calculator,
  CalendarPlus,
  Contact,
  Crop,
  FileArchive,
  FileDown,
  FileImage,
  Files,
  FileText,
  GraduationCap,
  IdCard,
  Image,
  Images,
  type LucideIcon,
  type LucideProps,
  PenLine,
  Percent,
  Printer,
  Repeat,
  Scale,
  Scissors,
  SearchCheck,
  SquareUser,
} from 'lucide-react';
import type { Hub } from '@formtools/shared/routes';
import type { ToolIcon as ToolIconName } from '@formtools/shared/tools';

/** Registry icon names (packages/shared/src/tools/types.ts) → lucide components. */
const ICONS: Readonly<Record<ToolIconName, LucideIcon>> = {
  scale: Scale,
  'user-square': SquareUser,
  'pen-line': PenLine,
  'file-archive': FileArchive,
  'arrow-up-wide-narrow': ArrowUpWideNarrow,
  repeat: Repeat,
  crop: Crop,
  printer: Printer,
  'calendar-plus': CalendarPlus,
  contact: Contact,
  'search-check': SearchCheck,
  'file-down': FileDown,
  'file-image': FileImage,
  images: Images,
  files: Files,
  scissors: Scissors,
  cake: Cake,
  percent: Percent,
};

const HUB_ICONS: Readonly<Record<Hub, LucideIcon>> = {
  'image-tools': Image,
  'pdf-tools': FileText,
  calculators: Calculator,
  exams: GraduationCap,
  'passport-visa-photo': IdCard,
};

export interface ToolIconProps extends LucideProps {
  readonly name: ToolIconName;
}

/** Decorative tool icon (always aria-hidden; the tool name is the accessible text). */
export function ToolIcon({ name, ...props }: ToolIconProps) {
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" focusable="false" {...props} />;
}

export interface HubIconProps extends LucideProps {
  readonly hub: Hub;
}

/** Decorative hub (category) icon. */
export function HubIcon({ hub, ...props }: HubIconProps) {
  const Icon = HUB_ICONS[hub];
  return <Icon aria-hidden="true" focusable="false" {...props} />;
}
