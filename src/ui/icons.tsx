import type { SVGProps } from "react";

/** The one icon set: Pixelarticons, on its own 24 px grid. Import icons from here only. */
export { Archive } from "pixelarticons/react/Archive.js";
export { Bookmark } from "pixelarticons/react/Bookmark.js";
export { Check } from "pixelarticons/react/Check.js";
export { ChevronDown } from "pixelarticons/react/ChevronDown.js";
export { ChevronRight } from "pixelarticons/react/ChevronRight.js";
export { ChevronUp } from "pixelarticons/react/ChevronUp.js";
export { Close } from "pixelarticons/react/Close.js";
export { Copy } from "pixelarticons/react/Copy.js";
export { Download } from "pixelarticons/react/Download.js";
export { Folder } from "pixelarticons/react/Folder.js";
export { FolderPlus } from "pixelarticons/react/FolderPlus.js";
export { GitBranch } from "pixelarticons/react/GitBranch.js";
export { Images } from "pixelarticons/react/Images.js";
export { Layout } from "pixelarticons/react/Layout.js";
export { Link as LinkIcon } from "pixelarticons/react/Link.js";
export { Menu } from "pixelarticons/react/Menu.js";
export { Minus } from "pixelarticons/react/Minus.js";
export { MoreHorizontal } from "pixelarticons/react/MoreHorizontal.js";
export { Pause } from "pixelarticons/react/Pause.js";
export { Pencil } from "pixelarticons/react/Pencil.js";
export { Play } from "pixelarticons/react/Play.js";
export { Plus } from "pixelarticons/react/Plus.js";
export { Search } from "pixelarticons/react/Search.js";
export { Settings2 } from "pixelarticons/react/Settings2.js";
export { Snowflake } from "pixelarticons/react/Snowflake.js";
export { Trash } from "pixelarticons/react/Trash.js";
export { Undo } from "pixelarticons/react/Undo.js";
export { Video } from "pixelarticons/react/Video.js";
export { Volume2 } from "pixelarticons/react/Volume2.js";
export { VolumeX } from "pixelarticons/react/VolumeX.js";
export { WarningDiamond } from "pixelarticons/react/WarningDiamond.js";

/** The free set has no up-right arrow, so this one is drawn on the same grid with the same 2 px cells. */
export function ArrowUpRight(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" {...props}>
      <path d="M8 6h10v10h-2v-6h-2V8H8V6Zm4 4h2v2h-2v-2Zm-2 2h2v2h-2v-2Zm-2 2h2v2H8v-2Zm-2 2h2v2H6v-2Z" />
    </svg>
  );
}
