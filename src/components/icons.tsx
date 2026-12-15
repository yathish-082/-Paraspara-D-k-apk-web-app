"use client";

import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...props }: P & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const HomeIcon = (p: P) => (
  <Icon {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h5v-6h4v6h5V9.5" /></Icon>
);
export const BookIcon = (p: P) => (
  <Icon {...p}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16" /><path d="M8 7h8" /></Icon>
);
export const CardsIcon = (p: P) => (
  <Icon {...p}><rect x="3" y="6" width="14" height="14" rx="2.5" /><path d="M7 3h11a3 3 0 0 1 3 3v10" /><path d="M7 11h6" /><path d="M7 15h4" /></Icon>
);
export const TargetIcon = (p: P) => (
  <Icon {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></Icon>
);
export const ChartIcon = (p: P) => (
  <Icon {...p}><path d="M4 20V4" /><path d="M4 20h16" /><path d="M8 16v-4" /><path d="M12 16V8" /><path d="M16 16v-7" /><path d="M20 16v-10" /></Icon>
);
export const UserIcon = (p: P) => (
  <Icon {...p}><circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></Icon>
);
export const PlusIcon = (p: P) => (
  <Icon {...p}><path d="M12 5v14" /><path d="M5 12h14" /></Icon>
);
export const CheckIcon = (p: P) => (
  <Icon {...p}><path d="m5 12 4.5 4.5L19 6.5" /></Icon>
);
export const XIcon = (p: P) => (
  <Icon {...p}><path d="M6 6l12 12" /><path d="M18 6 6 18" /></Icon>
);
export const ChevronRight = (p: P) => (
  <Icon {...p}><path d="m9 5 7 7-7 7" /></Icon>
);
export const ChevronLeft = (p: P) => (
  <Icon {...p}><path d="m15 5-7 7 7 7" /></Icon>
);
export const ChevronDown = (p: P) => (
  <Icon {...p}><path d="m5 9 7 7 7-7" /></Icon>
);
export const ArrowRight = (p: P) => (
  <Icon {...p}><path d="M4 12h15" /><path d="m13 6 6 6-6 6" /></Icon>
);
export const FlameIcon = (p: P) => (
  <Icon {...p}><path d="M12 3s4 4.2 4 8a4 4 0 0 1-8 0c0-1.4.5-2.6 1.2-3.6C7 9.4 6 11.6 6 14a6 6 0 0 0 12 0c0-4.8-3.2-8.6-6-11z" /></Icon>
);
export const BoltIcon = (p: P) => (
  <Icon {...p}><path d="M13 2 4.5 13.5H11l-1 8.5L19.5 10H13z" /></Icon>
);
export const ClockIcon = (p: P) => (
  <Icon {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Icon>
);
export const SettingsIcon = (p: P) => (
  <Icon {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.9l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.9-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.9.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.64 8.9a1.7 1.7 0 0 0-.34-1.9l-.06-.06A2 2 0 1 1 7.07 4.1l.06.06a1.7 1.7 0 0 0 1.9.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.9-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.9V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" /></Icon>
);
export const LogoutIcon = (p: P) => (
  <Icon {...p}><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M9 12h12" /><path d="m16 8 4 4-4 4" /><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /></Icon>
);
export const SearchIcon = (p: P) => (
  <Icon {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Icon>
);
export const UploadIcon = (p: P) => (
  <Icon {...p}><path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></Icon>
);
export const SparklesIcon = (p: P) => (
  <Icon {...p}><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /><path d="m5 15 .7 1.8L7.5 17l-1.8.7L5 19.5l-.7-1.8L2.5 17l1.8-.7z" /></Icon>
);
export const PlayIcon = (p: P) => (
  <Icon {...p}><path d="M7 4.5v15l13-7.5z" /></Icon>
);
export const PauseIcon = (p: P) => (
  <Icon {...p}><path d="M8 4v16" /><path d="M16 4v16" /></Icon>
);
export const FlagIcon = (p: P) => (
  <Icon {...p}><path d="M5 21V4" /><path d="M5 4h11l-1.5 4L16 12H5" /></Icon>
);
export const TrophyIcon = (p: P) => (
  <Icon {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 3" /><path d="M16 6h3a3 3 0 0 1-3 3" /><path d="M12 13v4" /><path d="M9 21h6" /><path d="M10 17h4l1 4H9z" /></Icon>
);
export const UsersIcon = (p: P) => (
  <Icon {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 5.5a3.5 3.5 0 0 1 0 6.8" /><path d="M18 14.5a5.5 5.5 0 0 1 3.5 5.5" /></Icon>
);
export const CalendarIcon = (p: P) => (
  <Icon {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4" /><path d="M16 3v4" /><path d="M3 10h18" /></Icon>
);
export const ShieldIcon = (p: P) => (
  <Icon {...p}><path d="M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></Icon>
);
export const MoonIcon = (p: P) => (
  <Icon {...p}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></Icon>
);
export const SunIcon = (p: P) => (
  <Icon {...p}><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m4.5 4.5 1.5 1.5" /><path d="m18 18 1.5 1.5" /><path d="m19.5 4.5-1.5 1.5" /><path d="m6 18-1.5 1.5" /></Icon>
);
export const TrashIcon = (p: P) => (
  <Icon {...p}><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 14h10l1-14" /><path d="M10 11v6" /><path d="M14 11v6" /></Icon>
);
export const EditIcon = (p: P) => (
  <Icon {...p}><path d="M4 20h4l11-11-4-4L4 16z" /><path d="m14 5 4 4" /></Icon>
);
export const RefreshIcon = (p: P) => (
  <Icon {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 5v6h-6" /></Icon>
);
export const DownloadIcon = (p: P) => (
  <Icon {...p}><path d="M12 4v12" /><path d="m7 11 5 5 5-5" /><path d="M4 20h16" /></Icon>
);
export const MenuIcon = (p: P) => (
  <Icon {...p}><path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" /></Icon>
);
export const HeartIcon = (p: P) => (
  <Icon {...p}><path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 7a4 4 0 0 1 7 3.5C19 15.6 12 20 12 20z" /></Icon>
);
export const MessageIcon = (p: P) => (
  <Icon {...p}><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8" /><path d="M8 12h5" /></Icon>
);
export const MicIcon = (p: P) => (
  <Icon {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></Icon>
);
export const VolumeIcon = (p: P) => (
  <Icon {...p}><path d="M4 10v4h3l4 4V6L7 10z" /><path d="M15 9a4 4 0 0 1 0 6" /><path d="M18 6a8 8 0 0 1 0 12" /></Icon>
);
export const MapIcon = (p: P) => (
  <Icon {...p}><path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14" /><path d="M15 6v14" /></Icon>
);
export const NoteIcon = (p: P) => (
  <Icon {...p}><path d="M5 3h9l5 5v13H5z" /><path d="M14 3v5h5" /><path d="M8 13h8" /><path d="M8 17h5" /></Icon>
);
export const WarningIcon = (p: P) => (
  <Icon {...p}><path d="M12 3 2.5 20h19z" /><path d="M12 9v5" /><path d="M12 17.2v.1" /></Icon>
);
export const InfoIcon = (p: P) => (
  <Icon {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5" /><path d="M12 8v.1" /></Icon>
);
export const GridIcon = (p: P) => (
  <Icon {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></Icon>
);
export const OfflineIcon = (p: P) => (
  <Icon {...p}><path d="M5 18h14a3.5 3.5 0 0 0 .5-7 5.5 5.5 0 0 0-10.6-1.6A4.5 4.5 0 0 0 5 18z" /><path d="m4 4 16 16" /></Icon>
);
export const LanguagesIcon = (p: P) => (
  <Icon {...p}><path d="M3 5h9" /><path d="M7.5 5v3c0 4-2 6-4.5 7" /><path d="M5 9c1.5 2.5 3.5 4.5 6 5.5" /><path d="m13 20 4-10 4 10" /><path d="M14.5 16.5h5" /></Icon>
);
