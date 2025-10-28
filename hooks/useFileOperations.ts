'use client';
import { useState, useCallback } from 'react';
import { FileNode, FileType } from '@/types/wiki';

export const useFileOperations = () => {
  const [treeData, setTreeData] = useState<FileNode[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [selectedFileType, setSelectedFileType] = useState<FileType>('md');

  const fetchTree = useCallback(async () => {
    try {
      const response = await fetch('/api/files');
      if (response.ok) {
        const data = await response.json();
        setTreeData(data);
      }
    } catch (error) {
      console.error('파일 트리 로드 중 오류:', error);
    }
  }, []);

  const loadFile = useCallback(async (filePath: string) => {
    try {
      const response = await fetch('/api/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'read', path: filePath }),
      });
      
      if (response.ok) {
        const data = await response.json();
        setContent(data.content);
        setSelectedFile(filePath);
        setIsEditing(false);
      }
    } catch (error) {
      console.error('파일 로드 중 오류:', error);
    }
  }, []);

  const saveFile = async () => {
    if (!selectedFile) return;
    
    try {
      const response = await fetch('/api/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'write', path: selectedFile, content }),
      });
      
      if (response.ok) {
        setIsEditing(false);
      }
    } catch (error) {
      console.error('파일 저장 중 오류:', error);
    }
  };

  const createFile = async (fileName: string, parentPath?: string) => {
    const extension = selectedFileType === 'md' ? '.md' : 
                     selectedFileType === 'txt' ? '.txt' :
                     selectedFileType === 'json' ? '.json' :
                     selectedFileType === 'js' ? '.js' :
                     selectedFileType === 'ts' ? '.ts' :
                     selectedFileType === 'css' ? '.css' : '.md';
    
    const fullPath = parentPath ? `${parentPath}/${fileName}${extension}` : `${fileName}${extension}`;
    const defaultContent = selectedFileType === 'md' ? `# ${fileName}\n\n` :
                          selectedFileType === 'json' ? '{\n  \n}' :
                          selectedFileType === 'js' ? '// JavaScript 파일\n\n' :
                          selectedFileType === 'ts' ? '// TypeScript 파일\n\n' :
                          selectedFileType === 'css' ? '/* CSS 파일 */\n\n' : '';
    
    try {
      const response = await fetch('/api/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'write', path: fullPath, content: defaultContent }),
      });
      
      if (response.ok) {
        fetchTree();
      } else {
        alert('파일 생성에 실패했습니다.');
      }
    } catch (error) {
      console.error('파일 생성 중 오류:', error);
    }
  };

  const createFolder = async (folderName: string, parentPath?: string) => {
    const fullPath = parentPath ? `${parentPath}/${folderName}` : folderName;
    
    try {
      const response = await fetch('/api/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'createFolder', path: fullPath }),
      });
      
      if (response.ok) {
        fetchTree();
      } else {
        const errorText = await response.text();
        alert(`폴더 생성에 실패했습니다: ${errorText}`);
      }
    } catch (error) {
      console.error('폴더 생성 중 오류:', error);
      alert('폴더 생성 중 오류가 발생했습니다.');
    }
  };

  const deleteFileOrFolder = async (path: string) => {
    if (confirm(`정말로 "${path}"를 삭제하시겠습니까?`)) {
      try {
        const response = await fetch('/api/file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete', path }),
        });
        
        if (response.ok) {
          fetchTree();
          // 삭제된 파일이 현재 선택된 파일이면 선택 해제
          if (selectedFile === path) {
            setSelectedFile(null);
            setContent('');
          }
        } else {
          const errorText = await response.text();
          alert(`삭제에 실패했습니다: ${errorText}`);
        }
      } catch (error) {
        console.error('삭제 중 오류:', error);
        alert('삭제 중 오류가 발생했습니다.');
      }
    }
  };

  return {
    // State
    treeData,
    selectedFile,
    content,
    isEditing,
    selectedFileType,
    
    // Setters
    setContent,
    setIsEditing,
    setSelectedFileType,
    
    // Operations
    fetchTree,
    loadFile,
    saveFile,
    createFile,
    createFolder,
    deleteFileOrFolder
  };
};