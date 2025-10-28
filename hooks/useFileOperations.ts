'use client';
import { useState, useCallback } from 'react';
import { FileNode, FileType } from '@/types/wiki';
import { filesApi, fileApi, getErrorMessage } from '@/utils/apiClient';

export const useFileOperations = () => {
  const [treeData, setTreeData] = useState<FileNode[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [selectedFileType, setSelectedFileType] = useState<FileType>('md');

  const fetchTree = useCallback(async () => {
    try {
      const response = await filesApi.getFileTree();
      if (response.success && response.data) {
        setTreeData(response.data as FileNode[]);
      } else {
        console.error('파일 트리 로드 실패:', getErrorMessage(response));
      }
    } catch (error) {
      console.error('파일 트리 로드 중 오류:', error);
    }
  }, []);

  const loadFile = useCallback(async (filePath: string) => {
    try {
      const response = await fileApi.read(filePath);
      
      if (response.success && response.data) {
        setContent(response.data as string);
        setSelectedFile(filePath);
        setIsEditing(false);
      } else {
        console.error('파일 로드 실패:', getErrorMessage(response));
      }
    } catch (error) {
      console.error('파일 로드 중 오류:', error);
    }
  }, []);

  const saveFile = async () => {
    if (!selectedFile) return;
    
    try {
      const response = await fileApi.update(selectedFile, content);
      
      if (response.success) {
        setIsEditing(false);
      } else {
        console.error('파일 저장 실패:', getErrorMessage(response));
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
      const response = await fileApi.create(fullPath, defaultContent);
      
      if (response.success) {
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
      const response = await fileApi.createFolder(fullPath);
      
      if (response.success) {
        fetchTree();
      } else {
        alert(`폴더 생성에 실패했습니다: ${getErrorMessage(response)}`);
      }
    } catch (error) {
      console.error('폴더 생성 중 오류:', error);
      alert('폴더 생성 중 오류가 발생했습니다.');
    }
  };

  const deleteFileOrFolder = async (path: string) => {
    if (confirm(`정말로 "${path}"를 삭제하시겠습니까?`)) {
      try {
        const response = await fileApi.delete(path);
        
        if (response.success) {
          fetchTree();
          // 삭제된 파일이 현재 선택된 파일이면 선택 해제
          if (selectedFile === path) {
            setSelectedFile(null);
            setContent('');
          }
        } else {
          alert(`삭제에 실패했습니다: ${getErrorMessage(response)}`);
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