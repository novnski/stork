import type { FunctionComponent, Ref, SVGProps } from "react";
import { ICON_KEY_BY_KEBAB_NAME, ICONS, type AcvilaIconKey } from "./data.ts";
import type { AcvilaIconPath } from "./types.ts";

export interface AcvilaIconProps extends Omit<SVGProps<SVGSVGElement>, "ref"> {
  readonly size?: number | string | undefined;
  readonly strokeWidth?: number | string | undefined;
  readonly absoluteStrokeWidth?: boolean | undefined;
  readonly filled?: boolean | undefined;
  readonly ref?: Ref<SVGSVGElement> | undefined;
}

export type AcvilaIcon = FunctionComponent<AcvilaIconProps>;
export type LucideIcon = AcvilaIcon;
export type LucideProps = AcvilaIconProps;

const FILL_CURRENT_RE = /\bfill-current\b/;

function renderPath(path: AcvilaIconPath, index: number) {
  return (
    <path
      key={index}
      d={path.d}
      fill={path.fill ?? "currentColor"}
      fillRule={path.fillRule}
      clipRule={path.clipRule}
      stroke={path.stroke}
      strokeWidth={path.strokeWidth}
      strokeLinecap={path.strokeLinecap}
      strokeLinejoin={path.strokeLinejoin}
      opacity={path.opacity}
    />
  );
}

function createAcvilaIcon(
  displayName: string,
  key: AcvilaIconKey,
  defaultFilled = false,
): AcvilaIcon {
  function IconComponent({
    size = 24,
    color = "currentColor",
    strokeWidth,
    absoluteStrokeWidth: _absoluteStrokeWidth,
    filled,
    className,
    children,
    ref,
    ...rest
  }: AcvilaIconProps) {
    const def = ICONS[key];
    const useFilled =
      filled ?? (defaultFilled || (className !== undefined && FILL_CURRENT_RE.test(className)));
    const paths =
      useFilled && "filledPaths" in def && def.filledPaths ? def.filledPaths : def.paths;
    const classes = className ? `acvila-icon lucide ${className}` : "acvila-icon lucide";
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        color={color}
        stroke="none"
        strokeWidth={strokeWidth}
        aria-hidden={rest["aria-label"] ? undefined : true}
        className={classes}
        {...rest}
      >
        {paths.map(renderPath)}
        {children}
      </svg>
    );
  }
  IconComponent.displayName = displayName;
  return IconComponent;
}

const dynamicIconCache = new Map<AcvilaIconKey, AcvilaIcon>();

export function acvilaIconByKebabName(name: string): AcvilaIcon | undefined {
  const key = ICON_KEY_BY_KEBAB_NAME[name];
  if (!key) return undefined;
  let icon = dynamicIconCache.get(key);
  if (!icon) {
    icon = createAcvilaIcon(key, key);
    dynamicIconCache.set(key, icon);
  }
  return icon;
}

export const Activity: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Activity", "Activity");
export const ActivityIcon: AcvilaIcon = Activity;
export const AlarmClock: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("AlarmClock", "AlarmClock");
export const AlarmClockFilledIcon: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "AlarmClockFilledIcon",
  "AlarmClock",
  true,
);
export const AlarmClockIcon: AcvilaIcon = AlarmClock;
export const AlarmClockOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "AlarmClockOff",
  "AlarmClockOff",
);
export const AlarmClockOffIcon: AcvilaIcon = AlarmClockOff;
export const AlertTriangle: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "AlertTriangle",
  "AlertTriangle",
);
export const AlertTriangleIcon: AcvilaIcon = AlertTriangle;
export const AppWindow: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("AppWindow", "AppWindow");
export const AppWindowIcon: AcvilaIcon = AppWindow;
export const Archive: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Archive", "Archive");
export const ArchiveIcon: AcvilaIcon = Archive;
export const ArchiveX: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ArchiveX", "ArchiveX");
export const ArchiveXIcon: AcvilaIcon = ArchiveX;
export const ArrowDown: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ArrowDown", "ArrowDown");
export const ArrowDownIcon: AcvilaIcon = ArrowDown;
export const ArrowDownUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ArrowDownUp",
  "ArrowDownUp",
);
export const ArrowDownUpIcon: AcvilaIcon = ArrowDownUp;
export const ArrowLeft: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ArrowLeft", "ArrowLeft");
export const ArrowLeftIcon: AcvilaIcon = ArrowLeft;
export const ArrowRight: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ArrowRight", "ArrowRight");
export const ArrowRightIcon: AcvilaIcon = ArrowRight;
export const ArrowRightLeft: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ArrowRightLeft",
  "ArrowRightLeft",
);
export const ArrowRightLeftIcon: AcvilaIcon = ArrowRightLeft;
export const ArrowUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ArrowUp", "ArrowUp");
export const ArrowUpCircle: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ArrowUpCircle",
  "ArrowUpCircle",
);
export const ArrowUpCircleIcon: AcvilaIcon = ArrowUpCircle;
export const ArrowUpDown: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ArrowUpDown",
  "ArrowUpDown",
);
export const ArrowUpDownIcon: AcvilaIcon = ArrowUpDown;
export const ArrowUpIcon: AcvilaIcon = ArrowUp;
export const ArrowUpLeft: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ArrowUpLeft",
  "ArrowUpLeft",
);
export const ArrowUpLeftIcon: AcvilaIcon = ArrowUpLeft;
export const ArrowUpRight: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ArrowUpRight",
  "ArrowUpRight",
);
export const ArrowUpRightIcon: AcvilaIcon = ArrowUpRight;
export const AtSign: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("AtSign", "AtSign");
export const AtSignIcon: AcvilaIcon = AtSign;
export const AudioLines: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("AudioLines", "AudioLines");
export const AudioLinesIcon: AcvilaIcon = AudioLines;
export const Battery: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Battery", "Battery");
export const BatteryIcon: AcvilaIcon = Battery;
export const Blocks: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Blocks", "Blocks");
export const BlocksIcon: AcvilaIcon = Blocks;
export const BookMarked: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("BookMarked", "BookMarked");
export const BookMarkedIcon: AcvilaIcon = BookMarked;
export const BookOpen: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("BookOpen", "BookOpen");
export const BookOpenIcon: AcvilaIcon = BookOpen;
export const Bookmark: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Bookmark", "Bookmark");
export const BookmarkIcon: AcvilaIcon = Bookmark;
export const Bot: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Bot", "Bot");
export const BotIcon: AcvilaIcon = Bot;
export const Box: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Box", "Box");
export const BoxIcon: AcvilaIcon = Box;
export const Brain: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Brain", "Brain");
export const BrainIcon: AcvilaIcon = Brain;
export const Bug: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Bug", "Bug");
export const BugIcon: AcvilaIcon = Bug;
export const Building: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Building", "Building");
export const BuildingIcon: AcvilaIcon = Building;
export const Cable: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Cable", "Cable");
export const CableIcon: AcvilaIcon = Cable;
export const Calendar: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Calendar", "Calendar");
export const CalendarArrowDown: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CalendarArrowDown",
  "CalendarArrowDown",
);
export const CalendarArrowDownIcon: AcvilaIcon = CalendarArrowDown;
export const CalendarArrowUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CalendarArrowUp",
  "CalendarArrowUp",
);
export const CalendarArrowUpIcon: AcvilaIcon = CalendarArrowUp;
export const CalendarClock: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CalendarClock",
  "CalendarClock",
);
export const CalendarClockIcon: AcvilaIcon = CalendarClock;
export const CalendarIcon: AcvilaIcon = Calendar;
export const Camera: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Camera", "Camera");
export const CameraIcon: AcvilaIcon = Camera;
export const ChartNoAxesColumn: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ChartNoAxesColumn",
  "ChartNoAxesColumn",
);
export const ChartNoAxesColumnIcon: AcvilaIcon = ChartNoAxesColumn;
export const Check: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Check", "Check");
export const CheckCheck: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("CheckCheck", "CheckCheck");
export const CheckCheckIcon: AcvilaIcon = CheckCheck;
export const CheckCircle2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CheckCircle2",
  "CheckCircle2",
);
export const CheckCircle2Icon: AcvilaIcon = CheckCircle2;
export const CheckIcon: AcvilaIcon = Check;
export const ChevronDown: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ChevronDown",
  "ChevronDown",
);
export const ChevronDownIcon: AcvilaIcon = ChevronDown;
export const ChevronLeft: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ChevronLeft",
  "ChevronLeft",
);
export const ChevronLeftIcon: AcvilaIcon = ChevronLeft;
export const ChevronRight: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ChevronRight",
  "ChevronRight",
);
export const ChevronRightIcon: AcvilaIcon = ChevronRight;
export const ChevronUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ChevronUp", "ChevronUp");
export const ChevronUpIcon: AcvilaIcon = ChevronUp;
export const ChevronsDownUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ChevronsDownUp",
  "ChevronsDownUp",
);
export const ChevronsDownUpIcon: AcvilaIcon = ChevronsDownUp;
export const ChevronsLeftRightEllipsis: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ChevronsLeftRightEllipsis",
  "ChevronsLeftRightEllipsis",
);
export const ChevronsLeftRightEllipsisIcon: AcvilaIcon = ChevronsLeftRightEllipsis;
export const ChevronsUpDown: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ChevronsUpDown",
  "ChevronsUpDown",
);
export const ChevronsUpDownIcon: AcvilaIcon = ChevronsUpDown;
export const Circle: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Circle", "Circle");
export const CircleAlert: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleAlert",
  "CircleAlert",
);
export const CircleAlertFilledIcon: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleAlertFilledIcon",
  "CircleAlert",
  true,
);
export const CircleAlertIcon: AcvilaIcon = CircleAlert;
export const CircleArrowUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleArrowUp",
  "CircleArrowUp",
);
export const CircleArrowUpIcon: AcvilaIcon = CircleArrowUp;
export const CircleCheck: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleCheck",
  "CircleCheck",
);
export const CircleCheckFilledIcon: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleCheckFilledIcon",
  "CircleCheck",
  true,
);
export const CircleCheckIcon: AcvilaIcon = CircleCheck;
export const CircleDashed: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleDashed",
  "CircleDashed",
);
export const CircleDashedIcon: AcvilaIcon = CircleDashed;
export const CircleDot: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("CircleDot", "CircleDot");
export const CircleDotDashed: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleDotDashed",
  "CircleDotDashed",
);
export const CircleDotDashedIcon: AcvilaIcon = CircleDotDashed;
export const CircleDotIcon: AcvilaIcon = CircleDot;
export const CircleHelp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("CircleHelp", "CircleHelp");
export const CircleHelpFilledIcon: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleHelpFilledIcon",
  "CircleHelp",
  true,
);
export const CircleHelpIcon: AcvilaIcon = CircleHelp;
export const CircleIcon: AcvilaIcon = Circle;
export const CircleSlash: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CircleSlash",
  "CircleSlash",
);
export const CircleSlashIcon: AcvilaIcon = CircleSlash;
export const CircleStop: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("CircleStop", "CircleStop");
export const CircleStopIcon: AcvilaIcon = CircleStop;
export const CircleX: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("CircleX", "CircleX");
export const CircleXIcon: AcvilaIcon = CircleX;
export const ClipboardCopy: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ClipboardCopy",
  "ClipboardCopy",
);
export const ClipboardCopyIcon: AcvilaIcon = ClipboardCopy;
export const Clock: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Clock", "Clock");
export const Clock3: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Clock3", "Clock3");
export const Clock3Icon: AcvilaIcon = Clock3;
export const ClockAlert: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ClockAlert", "ClockAlert");
export const ClockAlertIcon: AcvilaIcon = ClockAlert;
export const ClockIcon: AcvilaIcon = Clock;
export const Cloud: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Cloud", "Cloud");
export const CloudDownload: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CloudDownload",
  "CloudDownload",
);
export const CloudDownloadIcon: AcvilaIcon = CloudDownload;
export const CloudIcon: AcvilaIcon = Cloud;
export const CloudOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("CloudOff", "CloudOff");
export const CloudOffIcon: AcvilaIcon = CloudOff;
export const CloudUpload: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CloudUpload",
  "CloudUpload",
);
export const CloudUploadIcon: AcvilaIcon = CloudUpload;
export const Code: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Code", "Code");
export const Code2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Code2", "Code2");
export const Code2Icon: AcvilaIcon = Code2;
export const CodeIcon: AcvilaIcon = Code;
export const CodeXml: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("CodeXml", "CodeXml");
export const CodeXmlIcon: AcvilaIcon = CodeXml;
export const Columns2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Columns2", "Columns2");
export const Columns2Icon: AcvilaIcon = Columns2;
export const Copy: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Copy", "Copy");
export const CopyIcon: AcvilaIcon = Copy;
export const CornerLeftUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CornerLeftUp",
  "CornerLeftUp",
);
export const CornerLeftUpIcon: AcvilaIcon = CornerLeftUp;
export const CornerUpRight: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "CornerUpRight",
  "CornerUpRight",
);
export const CornerUpRightIcon: AcvilaIcon = CornerUpRight;
export const Cpu: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Cpu", "Cpu");
export const CpuIcon: AcvilaIcon = Cpu;
export const Database: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Database", "Database");
export const DatabaseIcon: AcvilaIcon = Database;
export const Download: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Download", "Download");
export const DownloadIcon: AcvilaIcon = Download;
export const Ellipsis: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Ellipsis", "Ellipsis");
export const EllipsisIcon: AcvilaIcon = Ellipsis;
export const Eraser: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Eraser", "Eraser");
export const EraserIcon: AcvilaIcon = Eraser;
export const ExternalLink: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ExternalLink",
  "ExternalLink",
);
export const ExternalLinkIcon: AcvilaIcon = ExternalLink;
export const Eye: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Eye", "Eye");
export const EyeIcon: AcvilaIcon = Eye;
export const EyeOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("EyeOff", "EyeOff");
export const EyeOffIcon: AcvilaIcon = EyeOff;
export const File: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("File", "File");
export const FileCode2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FileCode2", "FileCode2");
export const FileCode2Icon: AcvilaIcon = FileCode2;
export const FileDiff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FileDiff", "FileDiff");
export const FileDiffIcon: AcvilaIcon = FileDiff;
export const FileIcon: AcvilaIcon = File;
export const FileJson: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FileJson", "FileJson");
export const FileJsonIcon: AcvilaIcon = FileJson;
export const FilePenLine: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "FilePenLine",
  "FilePenLine",
);
export const FilePenLineIcon: AcvilaIcon = FilePenLine;
export const FileSearch: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FileSearch", "FileSearch");
export const FileSearchIcon: AcvilaIcon = FileSearch;
export const FileSpreadsheet: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "FileSpreadsheet",
  "FileSpreadsheet",
);
export const FileSpreadsheetIcon: AcvilaIcon = FileSpreadsheet;
export const FileText: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FileText", "FileText");
export const FileTextIcon: AcvilaIcon = FileText;
export const Files: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Files", "Files");
export const FilesIcon: AcvilaIcon = Files;
export const Film: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Film", "Film");
export const FilmIcon: AcvilaIcon = Film;
export const FlaskConical: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "FlaskConical",
  "FlaskConical",
);
export const FlaskConicalIcon: AcvilaIcon = FlaskConical;
export const FlaskConicalOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "FlaskConicalOff",
  "FlaskConicalOff",
);
export const FlaskConicalOffIcon: AcvilaIcon = FlaskConicalOff;
export const FoldVertical: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "FoldVertical",
  "FoldVertical",
);
export const FoldVerticalIcon: AcvilaIcon = FoldVertical;
export const Folder: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Folder", "Folder");
export const FolderClosed: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "FolderClosed",
  "FolderClosed",
);
export const FolderClosedIcon: AcvilaIcon = FolderClosed;
export const FolderCode: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FolderCode", "FolderCode");
export const FolderCodeIcon: AcvilaIcon = FolderCode;
export const FolderGit: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FolderGit", "FolderGit");
export const FolderGit2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FolderGit2", "FolderGit2");
export const FolderGit2Icon: AcvilaIcon = FolderGit2;
export const FolderGitIcon: AcvilaIcon = FolderGit;
export const FolderIcon: AcvilaIcon = Folder;
export const FolderOpen: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FolderOpen", "FolderOpen");
export const FolderOpenIcon: AcvilaIcon = FolderOpen;
export const FolderPlus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FolderPlus", "FolderPlus");
export const FolderPlusIcon: AcvilaIcon = FolderPlus;
export const FolderSearch: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "FolderSearch",
  "FolderSearch",
);
export const FolderSearchIcon: AcvilaIcon = FolderSearch;
export const FolderTree: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FolderTree", "FolderTree");
export const FolderTreeIcon: AcvilaIcon = FolderTree;
export const FolderX: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("FolderX", "FolderX");
export const FolderXIcon: AcvilaIcon = FolderX;
export const Gauge: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Gauge", "Gauge");
export const GaugeIcon: AcvilaIcon = Gauge;
export const GitBranch: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("GitBranch", "GitBranch");
export const GitBranchIcon: AcvilaIcon = GitBranch;
export const GitBranchPlus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "GitBranchPlus",
  "GitBranchPlus",
);
export const GitBranchPlusIcon: AcvilaIcon = GitBranchPlus;
export const GitCommit: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("GitCommit", "GitCommit");
export const GitCommitHorizontal: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "GitCommitHorizontal",
  "GitCommitHorizontal",
);
export const GitCommitHorizontalIcon: AcvilaIcon = GitCommitHorizontal;
export const GitCommitIcon: AcvilaIcon = GitCommit;
export const GitFork: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("GitFork", "GitFork");
export const GitForkIcon: AcvilaIcon = GitFork;
export const GitMerge: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("GitMerge", "GitMerge");
export const GitMergeIcon: AcvilaIcon = GitMerge;
export const GitPullRequestArrow: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "GitPullRequestArrow",
  "GitPullRequestArrow",
);
export const GitPullRequestArrowIcon: AcvilaIcon = GitPullRequestArrow;
export const GitPullRequestClosed: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "GitPullRequestClosed",
  "GitPullRequestClosed",
);
export const GitPullRequestClosedIcon: AcvilaIcon = GitPullRequestClosed;
export const GitPullRequestDraft: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "GitPullRequestDraft",
  "GitPullRequestDraft",
);
export const GitPullRequestDraftIcon: AcvilaIcon = GitPullRequestDraft;
export const Globe: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Globe", "Globe");
export const Globe2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Globe2", "Globe2");
export const Globe2Icon: AcvilaIcon = Globe2;
export const GlobeIcon: AcvilaIcon = Globe;
export const GripVertical: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "GripVertical",
  "GripVertical",
);
export const GripVerticalIcon: AcvilaIcon = GripVertical;
export const Hammer: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Hammer", "Hammer");
export const HammerIcon: AcvilaIcon = Hammer;
export const HardDrive: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("HardDrive", "HardDrive");
export const HardDriveIcon: AcvilaIcon = HardDrive;
export const Hash: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Hash", "Hash");
export const HashIcon: AcvilaIcon = Hash;
export const Headphones: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Headphones", "Headphones");
export const HeadphonesIcon: AcvilaIcon = Headphones;
export const History: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("History", "History");
export const HistoryIcon: AcvilaIcon = History;
export const Home: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Home", "Home");
export const HomeIcon: AcvilaIcon = Home;
export const Hourglass: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Hourglass", "Hourglass");
export const HourglassIcon: AcvilaIcon = Hourglass;
export const Image: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Image", "Image");
export const ImageIcon: AcvilaIcon = Image;
export const Inbox: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Inbox", "Inbox");
export const InboxIcon: AcvilaIcon = Inbox;
export const Info: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Info", "Info");
export const InfoIcon: AcvilaIcon = Info;
export const KeyRound: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("KeyRound", "KeyRound");
export const KeyRoundIcon: AcvilaIcon = KeyRound;
export const Keyboard: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Keyboard", "Keyboard");
export const KeyboardIcon: AcvilaIcon = Keyboard;
export const Languages: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Languages", "Languages");
export const LanguagesIcon: AcvilaIcon = Languages;
export const Laptop: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Laptop", "Laptop");
export const LaptopIcon: AcvilaIcon = Laptop;
export const Layers: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Layers", "Layers");
export const LayersIcon: AcvilaIcon = Layers;
export const LayoutGrid: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("LayoutGrid", "LayoutGrid");
export const LayoutGridIcon: AcvilaIcon = LayoutGrid;
export const Lightbulb: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Lightbulb", "Lightbulb");
export const LightbulbIcon: AcvilaIcon = Lightbulb;
export const Link: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Link", "Link");
export const Link2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Link2", "Link2");
export const Link2Icon: AcvilaIcon = Link2;
export const Link2Off: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Link2Off", "Link2Off");
export const Link2OffIcon: AcvilaIcon = Link2Off;
export const LinkIcon: AcvilaIcon = Link;
export const ListChecks: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ListChecks", "ListChecks");
export const ListChecksIcon: AcvilaIcon = ListChecks;
export const ListFilter: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ListFilter", "ListFilter");
export const ListFilterIcon: AcvilaIcon = ListFilter;
export const ListPlus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ListPlus", "ListPlus");
export const ListPlusIcon: AcvilaIcon = ListPlus;
export const ListTodo: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ListTodo", "ListTodo");
export const ListTodoIcon: AcvilaIcon = ListTodo;
export const ListTree: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ListTree", "ListTree");
export const ListTreeIcon: AcvilaIcon = ListTree;
export const LoaderCircle: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "LoaderCircle",
  "LoaderCircle",
);
export const LoaderCircleIcon: AcvilaIcon = LoaderCircle;
export const Lock: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Lock", "Lock");
export const LockIcon: AcvilaIcon = Lock;
export const LockKeyhole: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "LockKeyhole",
  "LockKeyhole",
);
export const LockKeyholeIcon: AcvilaIcon = LockKeyhole;
export const LockOpen: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("LockOpen", "LockOpen");
export const LockOpenIcon: AcvilaIcon = LockOpen;
export const MacMini: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("MacMini", "MacMini");
export const MacMiniIcon: AcvilaIcon = MacMini;
export const MacStudio: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("MacStudio", "MacStudio");
export const MacStudioIcon: AcvilaIcon = MacStudio;
export const Mail: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Mail", "Mail");
export const MailIcon: AcvilaIcon = Mail;
export const MailOpen: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("MailOpen", "MailOpen");
export const MailOpenIcon: AcvilaIcon = MailOpen;
export const Maximize: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Maximize", "Maximize");
export const Maximize2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Maximize2", "Maximize2");
export const Maximize2Icon: AcvilaIcon = Maximize2;
export const MaximizeIcon: AcvilaIcon = Maximize;
export const MemoryStick: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MemoryStick",
  "MemoryStick",
);
export const MemoryStickIcon: AcvilaIcon = MemoryStick;
export const MessageCircle: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessageCircle",
  "MessageCircle",
);
export const MessageCircleIcon: AcvilaIcon = MessageCircle;
export const MessageCircleQuestion: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessageCircleQuestion",
  "MessageCircleQuestion",
);
export const MessageCircleQuestionIcon: AcvilaIcon = MessageCircleQuestion;
export const MessageSquare: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessageSquare",
  "MessageSquare",
);
export const MessageSquareDashed: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessageSquareDashed",
  "MessageSquareDashed",
);
export const MessageSquareDashedIcon: AcvilaIcon = MessageSquareDashed;
export const MessageSquareIcon: AcvilaIcon = MessageSquare;
export const MessageSquareOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessageSquareOff",
  "MessageSquareOff",
);
export const MessageSquareOffIcon: AcvilaIcon = MessageSquareOff;
export const MessageSquarePlus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessageSquarePlus",
  "MessageSquarePlus",
);
export const MessageSquarePlusIcon: AcvilaIcon = MessageSquarePlus;
export const MessageSquareText: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessageSquareText",
  "MessageSquareText",
);
export const MessageSquareTextIcon: AcvilaIcon = MessageSquareText;
export const MessageSquareWarning: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessageSquareWarning",
  "MessageSquareWarning",
);
export const MessageSquareWarningIcon: AcvilaIcon = MessageSquareWarning;
export const MessagesSquare: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MessagesSquare",
  "MessagesSquare",
);
export const MessagesSquareIcon: AcvilaIcon = MessagesSquare;
export const Mic: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Mic", "Mic");
export const MicIcon: AcvilaIcon = Mic;
export const MicOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("MicOff", "MicOff");
export const MicOffIcon: AcvilaIcon = MicOff;
export const Minimize2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Minimize2", "Minimize2");
export const Minimize2Icon: AcvilaIcon = Minimize2;
export const Minus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Minus", "Minus");
export const MinusIcon: AcvilaIcon = Minus;
export const Monitor: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Monitor", "Monitor");
export const MonitorIcon: AcvilaIcon = Monitor;
export const MonitorUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("MonitorUp", "MonitorUp");
export const MonitorUpIcon: AcvilaIcon = MonitorUp;
export const Moon: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Moon", "Moon");
export const MoonIcon: AcvilaIcon = Moon;
export const MoreHorizontal: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MoreHorizontal",
  "MoreHorizontal",
);
export const MoreHorizontalIcon: AcvilaIcon = MoreHorizontal;
export const MoreVertical: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MoreVertical",
  "MoreVertical",
);
export const MoreVerticalIcon: AcvilaIcon = MoreVertical;
export const MousePointer2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MousePointer2",
  "MousePointer2",
);
export const MousePointer2Icon: AcvilaIcon = MousePointer2;
export const MousePointerClick: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MousePointerClick",
  "MousePointerClick",
);
export const MousePointerClickIcon: AcvilaIcon = MousePointerClick;
export const MoveUpRight: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "MoveUpRight",
  "MoveUpRight",
);
export const MoveUpRightIcon: AcvilaIcon = MoveUpRight;
export const OctagonAlert: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "OctagonAlert",
  "OctagonAlert",
);
export const OctagonAlertIcon: AcvilaIcon = OctagonAlert;
export const OctagonX: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("OctagonX", "OctagonX");
export const OctagonXIcon: AcvilaIcon = OctagonX;
export const Package: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Package", "Package");
export const PackageIcon: AcvilaIcon = Package;
export const PackageOpen: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "PackageOpen",
  "PackageOpen",
);
export const PackageOpenIcon: AcvilaIcon = PackageOpen;
export const PackagePlus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "PackagePlus",
  "PackagePlus",
);
export const PackagePlusIcon: AcvilaIcon = PackagePlus;
export const Paintbrush: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Paintbrush", "Paintbrush");
export const PaintbrushIcon: AcvilaIcon = Paintbrush;
export const Palette: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Palette", "Palette");
export const PaletteIcon: AcvilaIcon = Palette;
export const PanelLeft: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("PanelLeft", "PanelLeft");
export const PanelLeftIcon: AcvilaIcon = PanelLeft;
export const PanelRight: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("PanelRight", "PanelRight");
export const PanelRightIcon: AcvilaIcon = PanelRight;
export const PanelsTopLeft: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "PanelsTopLeft",
  "PanelsTopLeft",
);
export const PanelsTopLeftIcon: AcvilaIcon = PanelsTopLeft;
export const Paperclip: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Paperclip", "Paperclip");
export const PaperclipIcon: AcvilaIcon = Paperclip;
export const Pause: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Pause", "Pause");
export const PauseIcon: AcvilaIcon = Pause;
export const PenLine: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("PenLine", "PenLine");
export const PenLineIcon: AcvilaIcon = PenLine;
export const Pencil: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Pencil", "Pencil");
export const PencilIcon: AcvilaIcon = Pencil;
export const PictureInPicture2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "PictureInPicture2",
  "PictureInPicture2",
);
export const PictureInPicture2Icon: AcvilaIcon = PictureInPicture2;
export const Pilcrow: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Pilcrow", "Pilcrow");
export const PilcrowIcon: AcvilaIcon = Pilcrow;
export const Pin: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Pin", "Pin");
export const PinIcon: AcvilaIcon = Pin;
export const PinOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("PinOff", "PinOff");
export const PinOffIcon: AcvilaIcon = PinOff;
export const Play: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Play", "Play");
export const PlayIcon: AcvilaIcon = Play;
export const Plug: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Plug", "Plug");
export const Plug2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Plug2", "Plug2");
export const Plug2Icon: AcvilaIcon = Plug2;
export const PlugIcon: AcvilaIcon = Plug;
export const Plus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Plus", "Plus");
export const PlusIcon: AcvilaIcon = Plus;
export const Power: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Power", "Power");
export const PowerIcon: AcvilaIcon = Power;
export const Presentation: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "Presentation",
  "Presentation",
);
export const PresentationIcon: AcvilaIcon = Presentation;
export const QrCode: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("QrCode", "QrCode");
export const QrCodeIcon: AcvilaIcon = QrCode;
export const Quote: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Quote", "Quote");
export const QuoteIcon: AcvilaIcon = Quote;
export const RadioTower: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("RadioTower", "RadioTower");
export const RadioTowerIcon: AcvilaIcon = RadioTower;
export const Redo2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Redo2", "Redo2");
export const Redo2Icon: AcvilaIcon = Redo2;
export const RefreshCw: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("RefreshCw", "RefreshCw");
export const RefreshCwIcon: AcvilaIcon = RefreshCw;
export const Reply: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Reply", "Reply");
export const ReplyIcon: AcvilaIcon = Reply;
export const RotateCcw: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("RotateCcw", "RotateCcw");
export const RotateCcwIcon: AcvilaIcon = RotateCcw;
export const RotateCw: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("RotateCw", "RotateCw");
export const RotateCwIcon: AcvilaIcon = RotateCw;
export const Route: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Route", "Route");
export const RouteIcon: AcvilaIcon = Route;
export const Rows3: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Rows3", "Rows3");
export const Rows3Icon: AcvilaIcon = Rows3;
export const Scale: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Scale", "Scale");
export const ScaleIcon: AcvilaIcon = Scale;
export const Scan: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Scan", "Scan");
export const ScanIcon: AcvilaIcon = Scan;
export const ScrollText: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ScrollText", "ScrollText");
export const ScrollTextIcon: AcvilaIcon = ScrollText;
export const Search: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Search", "Search");
export const SearchIcon: AcvilaIcon = Search;
export const Send: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Send", "Send");
export const SendIcon: AcvilaIcon = Send;
export const Server: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Server", "Server");
export const ServerIcon: AcvilaIcon = Server;
export const Settings: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Settings", "Settings");
export const Settings2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Settings2", "Settings2");
export const Settings2Icon: AcvilaIcon = Settings2;
export const SettingsIcon: AcvilaIcon = Settings;
export const Shield: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Shield", "Shield");
export const ShieldAlertFilledIcon: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ShieldAlertFilledIcon",
  "ShieldAlertFilled",
);
export const ShieldCheck: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ShieldCheck",
  "ShieldCheck",
);
export const ShieldCheckIcon: AcvilaIcon = ShieldCheck;
export const ShieldIcon: AcvilaIcon = Shield;
export const ShieldOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("ShieldOff", "ShieldOff");
export const ShieldOffIcon: AcvilaIcon = ShieldOff;
export const ShieldQuestion: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "ShieldQuestion",
  "ShieldQuestion",
);
export const ShieldQuestionIcon: AcvilaIcon = ShieldQuestion;
export const Shuffle: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Shuffle", "Shuffle");
export const ShuffleIcon: AcvilaIcon = Shuffle;
export const Slash: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Slash", "Slash");
export const SlashIcon: AcvilaIcon = Slash;
export const SlidersHorizontal: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "SlidersHorizontal",
  "SlidersHorizontal",
);
export const SlidersHorizontalIcon: AcvilaIcon = SlidersHorizontal;
export const Smartphone: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Smartphone", "Smartphone");
export const SmartphoneIcon: AcvilaIcon = Smartphone;
export const SmilePlus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("SmilePlus", "SmilePlus");
export const SmilePlusIcon: AcvilaIcon = SmilePlus;
export const Square: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Square", "Square");
export const SquareArrowDownLeft: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "SquareArrowDownLeft",
  "SquareArrowDownLeft",
);
export const SquareArrowDownLeftIcon: AcvilaIcon = SquareArrowDownLeft;
export const SquareArrowOutUpRight: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "SquareArrowOutUpRight",
  "SquareArrowOutUpRight",
);
export const SquareArrowOutUpRightIcon: AcvilaIcon = SquareArrowOutUpRight;
export const SquareDashed: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "SquareDashed",
  "SquareDashed",
);
export const SquareDashedIcon: AcvilaIcon = SquareDashed;
export const SquareIcon: AcvilaIcon = Square;
export const SquarePen: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("SquarePen", "SquarePen");
export const SquarePenIcon: AcvilaIcon = SquarePen;
export const SquareSplitHorizontal: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "SquareSplitHorizontal",
  "SquareSplitHorizontal",
);
export const SquareSplitHorizontalIcon: AcvilaIcon = SquareSplitHorizontal;
export const SquareSplitVertical: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "SquareSplitVertical",
  "SquareSplitVertical",
);
export const SquareSplitVerticalIcon: AcvilaIcon = SquareSplitVertical;
export const SquareTerminal: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "SquareTerminal",
  "SquareTerminal",
);
export const SquareTerminalIcon: AcvilaIcon = SquareTerminal;
export const Star: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Star", "Star");
export const StarIcon: AcvilaIcon = Star;
export const Sun: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Sun", "Sun");
export const SunIcon: AcvilaIcon = Sun;
export const Table2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Table2", "Table2");
export const Table2Icon: AcvilaIcon = Table2;
export const Tablet: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Tablet", "Tablet");
export const TabletIcon: AcvilaIcon = Tablet;
export const Tag: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Tag", "Tag");
export const TagIcon: AcvilaIcon = Tag;
export const Target: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Target", "Target");
export const TargetIcon: AcvilaIcon = Target;
export const Terminal: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Terminal", "Terminal");
export const TerminalIcon: AcvilaIcon = Terminal;
export const TerminalSquare: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "TerminalSquare",
  "TerminalSquare",
);
export const TerminalSquareIcon: AcvilaIcon = TerminalSquare;
export const Text: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Text", "Text");
export const TextIcon: AcvilaIcon = Text;
export const TextSearch: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("TextSearch", "TextSearch");
export const TextSearchIcon: AcvilaIcon = TextSearch;
export const TextWrap: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("TextWrap", "TextWrap");
export const TextWrapIcon: AcvilaIcon = TextWrap;
export const Ticket: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Ticket", "Ticket");
export const TicketIcon: AcvilaIcon = Ticket;
export const Timer: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Timer", "Timer");
export const TimerIcon: AcvilaIcon = Timer;
export const Trash2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Trash2", "Trash2");
export const Trash2Icon: AcvilaIcon = Trash2;
export const TrendingDown: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "TrendingDown",
  "TrendingDown",
);
export const TrendingDownIcon: AcvilaIcon = TrendingDown;
export const TrendingUp: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("TrendingUp", "TrendingUp");
export const TrendingUpIcon: AcvilaIcon = TrendingUp;
export const TriangleAlert: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "TriangleAlert",
  "TriangleAlert",
);
export const TriangleAlertIcon: AcvilaIcon = TriangleAlert;
export const Type: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Type", "Type");
export const TypeIcon: AcvilaIcon = Type;
export const Undo2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Undo2", "Undo2");
export const Undo2Icon: AcvilaIcon = Undo2;
export const UnfoldVertical: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "UnfoldVertical",
  "UnfoldVertical",
);
export const UnfoldVerticalIcon: AcvilaIcon = UnfoldVertical;
export const Ungroup: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Ungroup", "Ungroup");
export const UngroupIcon: AcvilaIcon = Ungroup;
export const Unlink2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Unlink2", "Unlink2");
export const Unlink2Icon: AcvilaIcon = Unlink2;
export const Unplug: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Unplug", "Unplug");
export const UnplugIcon: AcvilaIcon = Unplug;
export const Upload: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Upload", "Upload");
export const UploadIcon: AcvilaIcon = Upload;
export const User: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("User", "User");
export const UserAlertFilledIcon: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "UserAlertFilledIcon",
  "UserAlertFilled",
);
export const UserCheck: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("UserCheck", "UserCheck");
export const UserCheckIcon: AcvilaIcon = UserCheck;
export const UserExclamation: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "UserExclamation",
  "UserExclamation",
);
export const UserExclamationIcon: AcvilaIcon = UserExclamation;
export const UserFilledIcon: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon(
  "UserFilledIcon",
  "User",
  true,
);
export const UserIcon: AcvilaIcon = User;
export const UserLock: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("UserLock", "UserLock");
export const UserLockIcon: AcvilaIcon = UserLock;
export const UserPlus: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("UserPlus", "UserPlus");
export const UserPlusIcon: AcvilaIcon = UserPlus;
export const UserRound: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("UserRound", "UserRound");
export const UserRoundIcon: AcvilaIcon = UserRound;
export const UserRoundX: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("UserRoundX", "UserRoundX");
export const UserRoundXIcon: AcvilaIcon = UserRoundX;
export const Users: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Users", "Users");
export const UsersIcon: AcvilaIcon = Users;
export const Volume2: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Volume2", "Volume2");
export const Volume2Icon: AcvilaIcon = Volume2;
export const VolumeOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("VolumeOff", "VolumeOff");
export const VolumeOffIcon: AcvilaIcon = VolumeOff;
export const VolumeX: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("VolumeX", "VolumeX");
export const VolumeXIcon: AcvilaIcon = VolumeX;
export const WifiOff: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("WifiOff", "WifiOff");
export const WifiOffIcon: AcvilaIcon = WifiOff;
export const Workflow: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Workflow", "Workflow");
export const WorkflowIcon: AcvilaIcon = Workflow;
export const WrapText: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("WrapText", "WrapText");
export const WrapTextIcon: AcvilaIcon = WrapText;
export const Wrench: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Wrench", "Wrench");
export const WrenchIcon: AcvilaIcon = Wrench;
export const X: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("X", "X");
export const XCircle: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("XCircle", "XCircle");
export const XCircleIcon: AcvilaIcon = XCircle;
export const XIcon: AcvilaIcon = X;
export const Zap: AcvilaIcon = /* @__PURE__ */ createAcvilaIcon("Zap", "Zap");
export const ZapIcon: AcvilaIcon = Zap;
