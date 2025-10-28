export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileNode[];
}

export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  target: FileNode | null;
  type: 'file' | 'folder' | 'empty';
  id: string;
  isRendering?: boolean;
}

export type FileType = 'md' | 'txt' | 'json' | 'js' | 'ts' | 'css';

export interface CreateDialogState {
  type: 'file' | 'folder';
  parentPath?: string;
}