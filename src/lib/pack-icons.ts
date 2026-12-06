import {
  Box,
  Boxes,
  BookOpen,
  Clapperboard,
  FileText,
  Film,
  Flag,
  GanttChart,
  Image as ImageIcon,
  Map as MapIcon,
  MessageSquare,
  Music4,
  Network,
  Package,
  ScrollText,
  Shield,
  Sparkles,
  Table2,
  UserRound,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

/**
 * 包 manifest 里的图标是字符串，避免让包依赖 React 或打包工具。
 * 这里只认一组常用图标，其余统一用 Boxes，保证包加载不会因为图标失败。
 */
const ICONS: Record<string, LucideIcon> = {
  box: Box,
  boxes: Boxes,
  book: BookOpen,
  'book-open': BookOpen,
  clapperboard: Clapperboard,
  file: FileText,
  'file-text': FileText,
  film: Film,
  flag: Flag,
  gantt: GanttChart,
  image: ImageIcon,
  map: MapIcon,
  message: MessageSquare,
  'message-square': MessageSquare,
  music: Music4,
  network: Network,
  package: Package,
  scroll: ScrollText,
  'scroll-text': ScrollText,
  shield: Shield,
  sparkles: Sparkles,
  table: Table2,
  user: UserRound,
  'user-round': UserRound,
  users: Users,
  workflow: Workflow,
};

export function resolvePackIcon(name: string | undefined): LucideIcon {
  if (!name) return Boxes;
  return ICONS[name.trim().toLowerCase()] ?? Boxes;
}
